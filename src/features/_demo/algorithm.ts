/**
 * Reference example (NOT a product feature). Shows feature developers the expected shape
 * of an algorithm module: a pure function, Fractions in → ComputeResult (Step[]) out,
 * stable keys, one idea per step — built from the shared step builders.
 * Built only into the e2e/demo bundle (demo.html, see vite.config.ts).
 */
import { cofactorExpand, RationalRing } from '../../core/cofactor';
import type { Matrix } from '../../core/matrix';
import { matrixTex } from '../../latex/tex';
import { matrixView, stepIds } from '../../steps/build';
import { cofactorExpansionSteps } from '../../steps/cofactor-steps';
import { rowCellKey, rowReductionSteps } from '../../steps/rowop-steps';
import type { ComputeResult, Step } from '../../steps/types';

export function demoSteps(a: Matrix, method: 'rref' | 'cofactor'): ComputeResult {
  const ids = stepIds('demo');
  const intro: Step = {
    id: ids(),
    title: 'Start with A',
    narration: method === 'rref' ? 'This is the matrix A. We will reduce it to reduced row echelon form.' : 'This is the matrix A. We will compute its determinant by cofactor expansion.',
    explanationTex: `A = ${matrixTex(a)}`,
    group: 'Setup',
    matrices: [matrixView('A', a, { label: 'A', ariaName: 'Matrix A', key: (i, j) => rowCellKey('A', i, j) })],
  };
  if (method === 'cofactor') {
    if (a.length !== a[0]?.length) return { ok: false, message: 'Cofactor expansion needs a square matrix.' };
    const steps = cofactorExpansionSteps(cofactorExpand(a, RationalRing), { ids });
    return { ok: true, steps: [{ ...intro, matrices: [matrixView('A', a, { label: 'A', ariaName: 'Matrix A' })] }, ...steps] };
  }
  const { steps, result } = rowReductionSteps(a, { ids, group: (c) => `Column ${c + 1}` });
  const final: Step = {
    id: ids(),
    title: 'Reduced row echelon form',
    narration: `Done. The rank of A is ${result.rank}.`,
    explanationTex: `\\operatorname{rref}(A) = ${matrixTex(result.rref)}`,
    group: 'Result',
    final: true,
    matrices: [matrixView('A', result.rref, { label: '\\operatorname{rref}(A)', ariaName: 'Matrix A', roles: (i, j) => (result.pivotCols[i] === j ? ['result'] : undefined) })],
    result: { label: 'Rank', tex: `\\operatorname{rank} A = ${result.rank}` },
  };
  return { ok: true, steps: [intro, ...steps, final] };
}
