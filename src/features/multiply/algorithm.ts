/**
 * Matrix multiplication (PRD F2, ARCHITECTURE §9 WP-1). Pure: Fractions in → Step[] out.
 *
 * Step list:
 *   1. dimension check (or a single error step when the inner sizes differ);
 *   2. per entry (row-major): optional "detail" steps, one per product a_ik·b_kj, then the
 *      entry step that writes c_ij;  — or, per row: one step per row of C;
 *   3. the final step with C = AB.
 *
 * Keys: A cells `A:i:j`, B cells `B:i:j`, C cells `C:i:j` (the placeholder "?" and the
 * computed value share the key, so the value slides into its cell).
 */
import { cols, rows, type Matrix } from '../../core/matrix';
import { Fraction } from '../../core/rational';
import { factorTex, matrixTex, productSumTex, roleTex } from '../../latex/tex';
import { matrixView, stepIds } from '../../steps/build';
import type { Annotation, ComputeResult, MatrixView, Role, Step } from '../../steps/types';

export type MulGranularity = 'entry' | 'row';

export interface MultiplyOptions {
  granularity: MulGranularity;
  /** Per-entry mode only: one detail step per product a_ik·b_kj before each entry step. */
  showProducts: boolean;
}

export type DimensionCheck =
  | { ok: true; m: number; n: number; p: number }
  | { ok: false; aCols: number; bRows: number; reverseDefined: boolean }; // reverseDefined ⇔ p = m

/** Largest size for which "Show each product" is on by default (ARCHITECTURE §9 WP-1). */
export const SHOW_PRODUCTS_MAX = 3;

export function checkDimensions(a: Matrix, b: Matrix): DimensionCheck {
  const m = rows(a);
  const n = cols(a);
  const q = rows(b);
  const p = cols(b);
  if (n === q) return { ok: true, m, n, p };
  return { ok: false, aCols: n, bRows: q, reverseDefined: p === m };
}

/** Default for the "Show each product" option: on when both matrices are at most 3×3. */
export function defaultShowProducts(aRows: number, aCols: number, bRows: number, bCols: number): boolean {
  return Math.max(aRows, aCols, bRows, bCols) <= SHOW_PRODUCTS_MAX;
}

/** Exact product with the per-entry terms kept (for the steps and for tests). */
export interface EntryTerms {
  products: Fraction[];
  value: Fraction;
}

export function entryTerms(a: Matrix, b: Matrix, i: number, j: number): EntryTerms {
  const n = cols(a);
  const products: Fraction[] = [];
  let value = Fraction.ZERO;
  for (let k = 0; k < n; k++) {
    const t = a[i]![k]!.mul(b[k]![j]!);
    products.push(t);
    value = value.add(t);
  }
  return { products, value };
}

// ---- TeX / speech helpers ---------------------------------------------------------

/** Subscript pair: c_{12} (indices are single digits, sizes ≤ 5). */
function sub(name: string, i: number | string, j: number | string): string {
  return `${name}_{${i}${j}}`;
}

function pluralize(n: number, word: string, plural = `${word}s`): string {
  return `${n} ${n === 1 ? word : plural}`;
}

/** `5 \cdot 0 + (-1) \cdot 4` for row i of A and column j of B. */
function writtenOut(a: Matrix, b: Matrix, i: number, j: number, upTo?: number): string {
  const n = upTo ?? cols(a);
  const pairs: [Fraction, Fraction][] = [];
  for (let k = 0; k < n; k++) pairs.push([a[i]![k]!, b[k]![j]!]);
  return productSumTex(pairs);
}

/** `4 + 0 + 12` from the product values. */
function valuesSum(products: readonly Fraction[]): string {
  return products.map((v, k) => (k === 0 ? v.toTex() : factorTex(v))).join(' + ');
}

/** Full entry formula: c_ij = Σ … = written out = values = result. */
export function entryFormulaTex(a: Matrix, b: Matrix, i: number, j: number): string {
  const { products, value } = entryTerms(a, b, i, j);
  const name = sub('c', i + 1, j + 1);
  const sigma = `\\sum_{k} ${sub('a', i + 1, 'k')} ${sub('b', 'k', j + 1)}`;
  const parts = [name, sigma, writtenOut(a, b, i, j)];
  if (products.length > 1) parts.push(valuesSum(products));
  parts.push(roleTex('result', value.toTex()));
  return parts.join(' = ');
}

function speechProducts(a: Matrix, b: Matrix, i: number, j: number): string {
  const n = cols(a);
  const parts: string[] = [];
  for (let k = 0; k < n; k++) parts.push(`${a[i]![k]!.toSpeech()} times ${b[k]![j]!.toSpeech()}`);
  return parts.join(' plus ');
}

// ---- views --------------------------------------------------------------------------

const FALK = 'stage--falk';

interface Highlight {
  /** Current row of A (and, in row mode, all of B is used). */
  row?: number;
  /** Current column of B. */
  col?: number;
  /** All columns of B are in use (row mode). */
  allCols?: boolean;
  /** Pair index k shown as operand (detail step), or 'all' to badge every pair. */
  operand?: number | 'all';
}

function viewA(a: Matrix, hl: Highlight): MatrixView {
  return matrixView('A', a, {
    label: 'A',
    ariaName: 'Matrix A',
    area: 'a',
    roles: (i, k) => {
      if (i !== hl.row) return undefined;
      const r: Role[] = ['current'];
      if (hl.operand === k) r.push('operand');
      return r;
    },
    badge: (i, k) => (i === hl.row && hl.col !== undefined && (hl.operand === 'all' || hl.operand === k) ? k + 1 : undefined),
  });
}

function viewB(b: Matrix, hl: Highlight): MatrixView {
  return matrixView('B', b, {
    label: 'B',
    ariaName: 'Matrix B',
    area: 'b',
    roles: (k, j) => {
      if (!hl.allCols && j !== hl.col) return undefined;
      const r: Role[] = ['current'];
      if (hl.operand === k) r.push('operand');
      return r;
    },
    badge: (k, j) => (j === hl.col && hl.row !== undefined && (hl.operand === 'all' || hl.operand === k) ? k + 1 : undefined),
  });
}

/** C with values written so far; `roles` decides the role of each cell. */
function viewC(values: readonly (readonly (Fraction | null)[])[], roles: (i: number, j: number) => Role[] | undefined): MatrixView {
  const display = values.map((r) => r.map((v) => (v ? v : '?')));
  return matrixView('C', display, {
    label: 'C = AB',
    ariaName: 'Matrix C equals A B',
    area: 'c',
    roles: (i, j) => {
      const r = roles(i, j) ?? [];
      return values[i]![j] !== null ? r : [...r, 'placeholder'];
    },
  });
}

function bands(hl: Highlight): Annotation[] {
  const out: Annotation[] = [];
  if (hl.row !== undefined) out.push({ kind: 'band', matrixKey: 'A', axis: 'row', index: hl.row });
  if (hl.col !== undefined) out.push({ kind: 'band', matrixKey: 'B', axis: 'col', index: hl.col });
  return out;
}

// ---- steps -----------------------------------------------------------------------------

export function multiplySteps(a: Matrix, b: Matrix, options: MultiplyOptions): ComputeResult {
  if (rows(a) === 0 || cols(a) === 0 || rows(b) === 0 || cols(b) === 0) return { ok: false, message: 'Both matrices need at least one row and one column.' };
  const ids = stepIds('mul');
  const dims = checkDimensions(a, b);
  if (!dims.ok) return { ok: true, steps: [mismatchStep(a, b, dims, ids())] };

  const { m, n, p } = dims;
  const steps: Step[] = [];
  const c: (Fraction | null)[][] = Array.from({ length: m }, () => Array.from({ length: p }, () => null));
  const snapshot = (): (Fraction | null)[][] => c.map((r) => [...r]);

  // 1. Dimension check.
  const inner = (x: number): string => roleTex('result', `\\underline{${x}}`);
  steps.push({
    id: ids(),
    title: 'Check the sizes',
    narration: `A is ${m} by ${n} and B is ${n} by ${p}. The inner sizes match: A has ${pluralize(n, 'column')} and B has ${pluralize(n, 'row')}. So the product C equals A B is defined and is ${m} by ${p}.`,
    explanation: `A is ${m}×${n} and B is ${n}×${p}. The [[result:inner sizes]] match (columns of A = rows of B = ${n}), so C = AB exists and has the outer sizes: ${m}×${p}. Each entry of C is a row of A combined with a column of B.`,
    explanationTex: `(${m} \\times ${inner(n)}) \\cdot (${inner(n)} \\times ${p}) \\;\\longrightarrow\\; ${m} \\times ${p}`,
    group: 'Sizes',
    layout: FALK,
    matrices: [viewA(a, {}), viewB(b, {}), viewC(snapshot(), () => undefined)],
    annotations: [
      { kind: 'chip', label: 'A', tex: `${m} \\times ${n}`, tone: 'neutral' },
      { kind: 'chip', label: 'B', tex: `${n} \\times ${p}`, tone: 'neutral' },
      { kind: 'chip', label: 'C = AB', tex: `${m} \\times ${p}`, tone: 'result' },
    ],
    result: { label: 'Result size', tex: `C \\in \\mathbb{Q}^{${m} \\times ${p}}` },
    why: 'Entry (i, j) of AB pairs the n entries of row i of A with the n entries of column j of B. That only works when A has exactly as many columns as B has rows.',
  });

  if (options.granularity === 'row') {
    for (let i = 0; i < m; i++) {
      const lines: string[] = [];
      const speech: string[] = [];
      for (let j = 0; j < p; j++) {
        const { value } = entryTerms(a, b, i, j);
        c[i]![j] = value;
        lines.push(`${sub('c', i + 1, j + 1)} &= ${writtenOut(a, b, i, j)} = ${roleTex('result', value.toTex())}`);
        speech.push(`entry ${i + 1} ${j + 1} is ${value.toSpeech()}`);
      }
      const rowVals = c[i]!.map((v) => v!);
      steps.push({
        id: ids(),
        title: `Row ${i + 1} of C`,
        narration: `Row ${i + 1} of C. Row ${i + 1} of A is combined with each of the ${pluralize(p, 'column')} of B: ${speech.join(', ')}.`,
        explanation: `Row ${i + 1} of C uses [[current:row ${i + 1} of A]] with every [[current:column of B]]: each entry is the sum of the ${pluralize(n, 'product')} of matching entries.`,
        explanationTex: `\\begin{aligned} ${lines.join(' \\\\ ')} \\end{aligned}`,
        group: 'Rows of C',
        layout: FALK,
        matrices: [viewA(a, { row: i }), viewB(b, { allCols: true }), viewC(snapshot(), (r) => (r === i ? ['result'] : undefined))],
        annotations: bands({ row: i }),
        result: { label: `Row ${i + 1} of C`, tex: matrixTex([rowVals]) },
      });
    }
  } else {
    for (let i = 0; i < m; i++)
      for (let j = 0; j < p; j++) {
        const { products, value } = entryTerms(a, b, i, j);
        const name = sub('c', i + 1, j + 1);
        const group = `Row ${i + 1} of C`;
        if (options.showProducts) {
          let running = Fraction.ZERO;
          for (let k = 0; k < n; k++) {
            const t = products[k]!;
            running = running.add(t);
            const ak = a[i]![k]!;
            const bk = b[k]![j]!;
            const soFar = products.slice(0, k + 1);
            const sumTex = k === 0 ? t.toTex() : `${valuesSum(soFar)} = ${running.toTex()}`;
            steps.push({
              id: ids(),
              title: `Entry (${i + 1}, ${j + 1}): product ${k + 1} of ${n}`,
              narration: `Entry ${i + 1} ${j + 1}, product ${k + 1} of ${n}: a ${i + 1} ${k + 1} times b ${k + 1} ${j + 1} is ${ak.toSpeech()} times ${bk.toSpeech()}, which is ${t.toSpeech()}. Running sum: ${running.toSpeech()}.`,
              explanation: `Pair ${k + 1}: entry ${k + 1} of [[current:row ${i + 1} of A]] times entry ${k + 1} of [[current:column ${j + 1} of B]] (the [[operand:matched pair]], badge ${k + 1}).`,
              explanationTex: `${roleTex('operand', `${sub('a', i + 1, k + 1)} ${sub('b', k + 1, j + 1)}`)} = ${factorTex(ak)} \\cdot ${factorTex(bk)} = ${t.toTex()}`,
              group,
              layout: FALK,
              matrices: [
                viewA(a, { row: i, col: j, operand: k }),
                viewB(b, { row: i, col: j, operand: k }),
                viewC(snapshot(), (r, s) => (r === i && s === j ? ['current'] : undefined)),
              ],
              annotations: [...bands({ row: i, col: j }), { kind: 'chip', label: `Entry (${i + 1}, ${j + 1}) so far`, tex: `${writtenOut(a, b, i, j, k + 1)} = ${running.toTex()}`, tone: 'current' }],
              result: { label: `Running sum for entry (${i + 1}, ${j + 1})`, tex: `${name} \\leftarrow ${sumTex}` },
            });
          }
        }
        c[i]![j] = value;
        steps.push({
          id: ids(),
          title: `Entry (${i + 1}, ${j + 1}): row ${i + 1} × column ${j + 1}`,
          narration: `Entry ${i + 1} ${j + 1} of C is row ${i + 1} of A times column ${j + 1} of B: ${speechProducts(a, b, i, j)}, which equals ${value.toSpeech()}.`,
          explanation: `Entry (${i + 1}, ${j + 1}) combines [[current:row ${i + 1} of A]] with [[current:column ${j + 1} of B]]: multiply the matching entries (same badge number), then add the ${pluralize(n, 'product')}. The [[result:result]] goes into C.`,
          explanationTex: entryFormulaTex(a, b, i, j),
          group,
          layout: FALK,
          matrices: [
            viewA(a, { row: i, col: j, operand: 'all' }),
            viewB(b, { row: i, col: j, operand: 'all' }),
            viewC(snapshot(), (r, s) => (r === i && s === j ? ['result'] : undefined)),
          ],
          annotations: bands({ row: i, col: j }),
          result: { label: 'C so far', tex: partialTex(c) },
        });
      }
  }

  // 3. Final.
  const C = c.map((r) => r.map((v) => v!));
  steps.push({
    id: ids(),
    title: 'Result: C = AB',
    narration: `Done. ${m * p === 1 ? 'The only entry of C is' : `All ${m * p} entries of C are`} computed, so C equals A B is the ${m} by ${p} matrix shown.`,
    explanation: `Every entry of C is computed. Entry (i, j) of AB is row i of A combined with column j of B.`,
    explanationTex: `AB = ${matrixTex(a)} ${matrixTex(b)} = ${matrixTex(C)}`,
    group: 'Result',
    layout: FALK,
    final: true,
    matrices: [viewA(a, {}), viewB(b, {}), viewC(c, () => ['result'])],
    result: { label: 'C = AB', tex: matrixTex(C) },
  });
  return { ok: true, steps };
}

/** "So far" matrix with \,? for entries not yet computed. */
function partialTex(c: readonly (readonly (Fraction | null)[])[]): string {
  return matrixTex(c.map((r) => r.map((v) => (v ? v.toTex() : '\\boldsymbol{?}'))));
}

function mismatchStep(a: Matrix, b: Matrix, dims: Extract<DimensionCheck, { ok: false }>, id: string): Step {
  const m = rows(a);
  const p = cols(b);
  const { aCols: n, bRows: q, reverseDefined } = dims;
  const bad = (x: number): string => roleTex('pivot', `\\boxed{${x}}`);
  const message = `A has ${pluralize(n, 'column')} but B has ${pluralize(q, 'row')}. To multiply, the number of columns of A must equal the number of rows of B.`;
  const hint = reverseDefined
    ? `B·A is defined, though (B has ${pluralize(p, 'column')} and A has ${pluralize(m, 'row')}): use “Try B·A” to swap the matrices.`
    : `B·A is not defined either (B has ${pluralize(p, 'column')} but A has ${pluralize(m, 'row')}). Change the sizes so that the columns of A match the rows of B.`;
  return {
    id,
    title: 'Sizes don’t match',
    narration: `The sizes don't match. ${message} ${reverseDefined ? 'B times A is defined, so you can try B times A instead.' : 'B times A is not defined either.'}`,
    explanation: `${message} No product is computed.`,
    explanationTex: `(${m} \\times ${bad(n)}) \\cdot (${bad(q)} \\times ${p}) : \\quad ${n} \\neq ${q}`,
    group: 'Sizes',
    matrices: [viewA(a, {}), { key: 'times', text: '\\cdot', tex: true }, viewB(b, {})],
    annotations: [
      { kind: 'chip', label: 'Columns of A', tex: String(n), tone: 'warning' },
      { kind: 'chip', label: 'Rows of B', tex: String(q), tone: 'warning' },
      { kind: 'callout', tone: 'error', text: message },
      { kind: 'callout', tone: 'info', text: hint },
    ],
    why: 'Entry (i, j) of AB pairs each entry of row i of A with an entry of column j of B. If a row of A and a column of B have different lengths, some entries have no partner, so the product is not defined.',
  };
}
