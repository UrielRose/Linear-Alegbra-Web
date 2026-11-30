/**
 * Shared step builder: Gaussian / Gauss–Jordan elimination as animated row-operation
 * steps. Used by the Jordan package (RREF of A − λI, generalized eigenvectors) and
 * available to the determinant package (echelon form without scaling) and the demo.
 *
 * Row identity: cell keys follow the row CONTENT, not its position, so a swap renders
 * as the two rows physically exchanging places (FLIP), as DESIGN §2.4 requires.
 */
import type { Matrix } from '../core/matrix';
import { rref, type RowOp, type RrefOptions, type RrefResult } from '../core/rref';
import { rowOpSpeech, rowOpTex } from '../latex/tex';
import { matrixView, type MatrixViewOptions } from './build';
import type { Role, Step } from './types';

export interface RowReductionStepOptions extends RrefOptions {
  /** Step id generator (see stepIds). */
  ids: () => string;
  /** Stage key of the matrix (default "A"). */
  matrixKey?: string;
  /** KaTeX label (default = matrixKey). */
  label?: string;
  /** Plain name for screen readers (default "Matrix <key>"). */
  ariaName?: string;
  /** Timeline group for every step, or per pivot column. */
  group?: string | ((pivotCol: number) => string);
  /** Vertical bar position for augmented matrices. */
  augmentAfter?: number;
  size?: MatrixViewOptions['size'];
  /** Extra sentence appended to each explanation, by op kind (e.g. det bookkeeping). */
  explainSuffix?: (op: RowOp) => string;
}

export interface RowReductionSteps {
  steps: Step[];
  result: RrefResult;
  /** Row identity after all ops: rowIds[i] = original index of the row now at position i. */
  rowIds: number[];
}

/** Cell key helper used by rowReductionSteps (exported so features can continue the keying). */
export function rowCellKey(matrixKey: string, rowId: number, col: number): string {
  return `${matrixKey}:r${rowId}:${col}`;
}

export function rowReductionSteps(input: Matrix, opts: RowReductionStepOptions): RowReductionSteps {
  const key = opts.matrixKey ?? 'A';
  const result = rref(input, opts);
  let rowIds = input.map((_, i) => i);
  const steps: Step[] = [];
  const groupFor = (col: number): string | undefined => (typeof opts.group === 'function' ? opts.group(col) : opts.group);

  for (const s of result.steps) {
    const { op, pivot } = s;
    if (op.kind === 'swap') {
      const next = [...rowIds];
      next[op.i] = rowIds[op.j]!;
      next[op.j] = rowIds[op.i]!;
      rowIds = next;
    }
    const ids = rowIds;
    const changedRows = op.kind === 'swap' ? [op.i, op.j] : op.kind === 'scale' ? [op.row] : [op.target];
    const roles = (i: number, j: number): Role[] | undefined => {
      if (i === pivot.row && j === pivot.col) return ['pivot'];
      if (op.kind === 'add' && i === op.target && j === pivot.col) return ['zero', 'changed'];
      if (changedRows.includes(i)) return ['changed'];
      if (op.kind === 'add' && i === op.source) return ['current'];
      return undefined;
    };
    const view = matrixView(key, s.after, {
      label: opts.label ?? key,
      ariaName: opts.ariaName ?? `Matrix ${key}`,
      roles,
      key: (i, j) => rowCellKey(key, ids[i]!, j),
      ...(opts.augmentAfter !== undefined ? { augmentAfter: opts.augmentAfter } : {}),
      ...(opts.size ? { size: opts.size } : {}),
    });
    const sourceRow = op.kind === 'add' ? op.source : op.kind === 'swap' ? op.j : undefined;
    const targetRow = op.kind === 'swap' ? op.i : op.kind === 'scale' ? op.row : op.target;
    const reason =
      op.kind === 'swap'
        ? `The pivot position in column ${pivot.col + 1} holds 0, so bring up a row with a non-zero entry.`
        : op.kind === 'scale'
          ? `Scale row ${op.row + 1} so the pivot becomes 1.`
          : `Make the entry in row ${op.target + 1}, column ${pivot.col + 1} zero using the pivot row.`;
    const suffix = opts.explainSuffix?.(op) ?? '';
    const step: Step = {
      id: opts.ids(),
      title: op.kind === 'swap' ? `Swap rows ${op.i + 1} and ${op.j + 1}` : op.kind === 'scale' ? `Scale row ${op.row + 1}` : `Clear row ${op.target + 1}, column ${pivot.col + 1}`,
      narration: `${rowOpSpeech(op)} ${reason}${suffix ? ` ${suffix}` : ''}`,
      explanation: `${reason}${suffix ? ` ${suffix}` : ''}`,
      explanationTex: rowOpTex(op),
      matrices: [view],
      annotations: [{ kind: 'rowop', matrixKey: key, targetRow, ...(sourceRow !== undefined ? { sourceRow } : {}), tex: rowOpTex(op) }],
      compound: op.kind !== 'scale',
    };
    const g = groupFor(pivot.col);
    if (g) step.group = g;
    steps.push(step);
  }
  return { steps, result, rowIds };
}
