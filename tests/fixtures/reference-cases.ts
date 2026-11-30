/**
 * QA reference cases (docs/TEST_PLAN.md, PRD §7) as typed data.
 *
 * Every number here was computed independently of the app code (Leibniz-formula
 * determinants and characteristic polynomials, separate RREF / null space / Jordan-chain /
 * Gram–Schmidt implementations, all in exact rational arithmetic) and the key values
 * were re-checked by hand. `reference-cases.test.ts` cross-checks them against `src/core`.
 *
 * Conventions
 * - All exact numbers are strings in `Fraction.toString()` form: "3", "-2", "3/4".
 * - Matrices are row-major `Q[][]`. Indices in this file are 1-based (as shown in the UI).
 * - Polynomials are coefficient lists in DESCENDING powers of λ: ["1", "-4", "3"] = λ² − 4λ + 3.
 * - Surds use `Surd.toString()` form: "√6", "2√2", "√6/6", "-√6/3", "5√2".
 * - Quadratic roots are p ± q (kind 'real') or p ± q·i (kind 'complex'); q is a surd string.
 *
 * Generated with a throwaway Python script (fractions module); edit by regenerating or with care.
 */

/** An exact rational, e.g. "3/4" or "-2". */
export type Q = string;
export type QMatrix = readonly (readonly Q[])[];

// ---------------------------------------------------------------------------- types

interface CaseBase {
  /** Reference case ID, e.g. "DET-R03". Test case IDs in TEST_PLAN.md refer to these. */
  id: string;
  title: string;
  /** PRD acceptance criteria this case is evidence for. */
  acs: readonly string[];
}

/** R_target ← R_target − multiplier · R_source (1-based rows). */
export type DetRowOp =
  | { kind: 'swap'; i: number; j: number }
  | { kind: 'add'; target: number; source: number; multiplier: Q };

export interface DetCase extends CaseBase {
  A: QMatrix;
  det: Q;
  verdict: 'invertible' | 'singular';
  /** PRD F1 row reduction: first non-zero pivot at/below, swaps + eliminations, no scaling. */
  rowReduction: {
    swaps: number;
    /** 1-based column with no pivot (the method stops there), or null. */
    singularColumn: number | null;
    /** Every operation in order (eliminations skip rows that already have a 0). */
    ops: readonly DetRowOp[];
    /** Upper-triangular U (null when the method stopped at a missing pivot). */
    upper: QMatrix | null;
  };
  /** Cofactor method offered (n ≤ 4, DET-AC-07). */
  cofactorAvailable: boolean;
  /**
   * Expected automatic cofactor line, "r1".."r5" | "c1".."c5" (only set where the case is about
   * the choice). Uses the foundation rule: max zeros; on ties any row beats any column, then
   * the lowest index (see TEST_PLAN.md ambiguity A-1).
   */
  autoLine?: string;
}

export interface MulCase extends CaseBase {
  A: QMatrix;
  B: QMatrix;
  /** A is m×n, B is q×p. */
  dims: { m: number; n: number; q: number; p: number };
  /** C = AB, or null on a dimension mismatch. */
  product: QMatrix | null;
  /** Per-entry mode entry steps (m·p) when defined. */
  entrySteps?: number;
  /** Per-row mode row steps (m) when defined. */
  rowSteps?: number;
  /** Mismatch only: B·A is defined (p = m). */
  reverseDefined?: boolean;
  /** Mismatch only, when reverseDefined: the expected B·A. */
  reverseProduct?: QMatrix;
}

export interface Eigenvalue {
  value: Q;
  multiplicity: number;
}

export interface QuadraticRootsRef {
  kind: 'real' | 'complex';
  /** Real part / centre p. */
  p: Q;
  /** Half-width q as a surd string ("√5/2", "1", "√2"). */
  q: string;
}

export interface CpCase extends CaseBase {
  A: QMatrix;
  n: number;
  /** p(λ) = det(A − λI), descending coefficients. */
  poly: readonly Q[];
  /** det(λI − A) = (−1)ⁿ p(λ), descending coefficients. */
  monic: readonly Q[];
  trace: Q;
  det: Q;
  /** Rational roots, ascending, with algebraic multiplicity. */
  eigenvalues: readonly Eigenvalue[];
  /** Monic factor left after dividing out all rational roots (["1"] when p splits over ℚ). */
  residual: readonly Q[];
  /** Present when the residual is an irreducible quadratic. */
  quadratic?: QuadraticRootsRef;
  /** Upper or lower triangular (explanation names the diagonal as eigenvalues). */
  triangular: boolean;
}

export interface EigenInfoRef {
  value: Q;
  algebraic: number;
  geometric: number;
  /** Null-space basis of A − λI: free variable = 1, then scaled to primitive integers (JF-AC-09). */
  eigenvectors: readonly (readonly Q[])[];
  /** r_k = rank((A − λI)^k), k = 1, 2, … up to the first value that repeats (repeat excluded). */
  rankSequence: readonly number[];
  /** Jordan block sizes for this eigenvalue, descending. */
  blockSizes: readonly number[];
}

export type JfCase = CaseBase & {
  A: QMatrix;
  n: number;
} & (
    | {
        kind: 'ok';
        diagonalizable: boolean;
        /** Eigenvalues with g < a (named in the verdict). */
        defective: readonly Q[];
        /** Ascending by eigenvalue. */
        eigen: readonly EigenInfoRef[];
        blocks: readonly { eigenvalue: Q; size: number }[];
        /** J (or D): eigenvalues ascending, blocks by size descending, 1s on the superdiagonal. */
        J: QMatrix;
        /**
         * P produced by the deterministic chain rule of ARCHITECTURE WP-4 (top-down, first
         * null-space basis vector that raises the rank). P is not unique: tests must assert
         * AP = PJ and invertibility; equality with this P is a determinism check only.
         */
        P: QMatrix;
        Pinv: QMatrix;
      }
    | {
        kind: 'non-rational';
        poly: readonly Q[];
        rationalEigenvalues: readonly Eigenvalue[];
        residual: readonly Q[];
        /** p is square-free (all eigenvalues distinct) ⇒ "diagonalizable over ℂ" note. */
        distinct: boolean;
        quadratic?: QuadraticRootsRef;
      }
  );

export interface GsProjectionRef {
  /** 1-based position of u_i among the KEPT (non-discarded) vectors. */
  onto: number;
  /** v_j · u_i with the unnormalised, un-rescaled u_i. */
  dotVU: Q;
  /** u_i · u_i */
  dotUU: Q;
  /** dotVU / dotUU, reduced. */
  coef: Q;
}

export interface GsTraceRef {
  /** 1-based input vector index. */
  index: number;
  /** v_j = 0 ("zero vector, skipped"). Projections are not specified for zero inputs. */
  zeroInput: boolean;
  /** u_j = 0 → discarded. */
  dependent: boolean;
  projections: readonly GsProjectionRef[];
  /** u_j = v_j − Σ proj (before any integer rescaling). */
  u: readonly Q[];
}

export interface GsBasisRef {
  /** u rescaled to a primitive integer vector (direction preserved). */
  uInt: readonly Q[];
  /** ‖uInt‖² */
  normSq: Q;
  /** ‖uInt‖ simplified, e.g. "√6", "2√5", "5". */
  norm: string;
  /** 1/‖uInt‖ rationalised, e.g. "√6/6". */
  scale: string;
  /** e = uInt/‖uInt‖ entry by entry, rationalised surd strings. */
  unit: readonly string[];
}

export interface GsCase extends CaseBase {
  /** The input vectors v₁…v_k (each of length n). Enter them as COLUMNS of the n×k grid. */
  vectors: readonly (readonly Q[])[];
  n: number;
  k: number;
  trace: readonly GsTraceRef[];
  basis: readonly GsBasisRef[];
  /** 1-based indices of discarded inputs (zero or dependent). */
  discarded: readonly number[];
  rank: number;
}

// ---------------------------------------------------------------------------- data

export const DET_CASES: readonly DetCase[] = [
  {
    id: 'DET-R01',
    title: 'Identity I3',
    acs: ['DET-AC-01', 'DET-AC-08'],
    A: [['1', '0', '0'], ['0', '1', '0'], ['0', '0', '1']],
    det: '1',
    verdict: 'invertible',
    rowReduction: { swaps: 0, singularColumn: null, ops: [], upper: [['1', '0', '0'], ['0', '1', '0'], ['0', '0', '1']] },
    cofactorAvailable: true,
  },
  {
    id: 'DET-R02',
    title: '2x2 [[2,1],[1,3]]',
    acs: ['DET-AC-01', 'DET-AC-10'],
    A: [['2', '1'], ['1', '3']],
    det: '5',
    verdict: 'invertible',
    rowReduction: {
      swaps: 0,
      singularColumn: null,
      ops: [{ kind: 'add', target: 2, source: 1, multiplier: '1/2' }],
      upper: [['2', '1'], ['0', '5/2']],
    },
    cofactorAvailable: true,
  },
  {
    id: 'DET-R03',
    title: '3x3 needing a row swap',
    acs: ['DET-AC-01', 'DET-AC-02', 'DET-AC-03', 'DET-AC-08'],
    A: [['0', '2', '1'], ['1', '1', '0'], ['2', '0', '3']],
    det: '-8',
    verdict: 'invertible',
    rowReduction: {
      swaps: 1,
      singularColumn: null,
      ops: [
        { kind: 'swap', i: 1, j: 2 },
        { kind: 'add', target: 3, source: 1, multiplier: '2' },
        { kind: 'add', target: 3, source: 2, multiplier: '-1' },
      ],
      upper: [['1', '1', '0'], ['0', '2', '1'], ['0', '0', '4']],
    },
    cofactorAvailable: true,
  },
  {
    id: 'DET-R04',
    title: 'Singular 3x3 (dependent rows)',
    acs: ['DET-AC-01', 'DET-AC-04', 'DET-AC-08'],
    A: [['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9']],
    det: '0',
    verdict: 'singular',
    rowReduction: {
      swaps: 0,
      singularColumn: 3,
      ops: [
        { kind: 'add', target: 2, source: 1, multiplier: '4' },
        { kind: 'add', target: 3, source: 1, multiplier: '7' },
        { kind: 'add', target: 3, source: 2, multiplier: '2' },
      ],
      upper: null,
    },
    cofactorAvailable: true,
  },
  {
    id: 'DET-R05',
    title: '4x4 with fractions',
    acs: ['DET-AC-01', 'DET-AC-03', 'DET-AC-08'],
    A: [['1/2', '1', '0', '2'], ['1', '1/3', '1', '0'], ['0', '2', '1/4', '1'], ['3', '0', '1', '-1']],
    det: '157/24',
    verdict: 'invertible',
    rowReduction: {
      swaps: 0,
      singularColumn: null,
      ops: [
        { kind: 'add', target: 2, source: 1, multiplier: '2' },
        { kind: 'add', target: 4, source: 1, multiplier: '6' },
        { kind: 'add', target: 3, source: 2, multiplier: '-6/5' },
        { kind: 'add', target: 4, source: 2, multiplier: '18/5' },
        { kind: 'add', target: 4, source: 3, multiplier: '-52/29' },
      ],
      upper: [
        ['1/2', '1', '0', '2'],
        ['0', '-5/3', '1', '-4'],
        ['0', '0', '29/20', '-19/5'],
        ['0', '0', '0', '-157/29'],
      ],
    },
    cofactorAvailable: true,
  },
  {
    id: 'DET-R06',
    title: '5x5 integer',
    acs: ['DET-AC-01', 'DET-AC-07', 'UX-AC-11'],
    A: [
      ['2', '-1', '0', '3', '1'],
      ['1', '0', '2', '-1', '4'],
      ['0', '3', '1', '2', '-2'],
      ['4', '1', '-1', '0', '3'],
      ['-2', '2', '3', '1', '0'],
    ],
    det: '112',
    verdict: 'invertible',
    rowReduction: {
      swaps: 0,
      singularColumn: null,
      ops: [
        { kind: 'add', target: 2, source: 1, multiplier: '1/2' },
        { kind: 'add', target: 4, source: 1, multiplier: '2' },
        { kind: 'add', target: 5, source: 1, multiplier: '-1' },
        { kind: 'add', target: 3, source: 2, multiplier: '6' },
        { kind: 'add', target: 4, source: 2, multiplier: '6' },
        { kind: 'add', target: 5, source: 2, multiplier: '2' },
        { kind: 'add', target: 4, source: 3, multiplier: '13/11' },
        { kind: 'add', target: 5, source: 3, multiplier: '1/11' },
        { kind: 'add', target: 5, source: 4, multiplier: '-41/61' },
      ],
      upper: [
        ['2', '-1', '0', '3', '1'],
        ['0', '1/2', '2', '-5/2', '7/2'],
        ['0', '0', '-11', '17', '-23'],
        ['0', '0', '0', '-122/11', '79/11'],
        ['0', '0', '0', '0', '56/61'],
      ],
    },
    cofactorAvailable: false,
  },
  {
    id: 'DET-R07',
    title: '1x1',
    acs: ['DET-AC-01'],
    A: [['-7']],
    det: '-7',
    verdict: 'invertible',
    rowReduction: { swaps: 0, singularColumn: null, ops: [], upper: [['-7']] },
    cofactorAvailable: true,
  },
  {
    id: 'DET-R08',
    title: 'Zero row (swap before the missing pivot)',
    acs: ['DET-AC-01', 'DET-AC-02', 'DET-AC-04', 'DET-AC-08'],
    A: [['1', '2', '3'], ['0', '0', '0'], ['4', '5', '6']],
    det: '0',
    verdict: 'singular',
    rowReduction: {
      swaps: 1,
      singularColumn: 3,
      ops: [{ kind: 'add', target: 3, source: 1, multiplier: '4' }, { kind: 'swap', i: 2, j: 3 }],
      upper: null,
    },
    cofactorAvailable: true,
  },
  {
    id: 'DET-R09',
    title: 'Zero matrix 3x3',
    acs: ['DET-AC-01', 'DET-AC-04'],
    A: [['0', '0', '0'], ['0', '0', '0'], ['0', '0', '0']],
    det: '0',
    verdict: 'singular',
    rowReduction: { swaps: 0, singularColumn: 1, ops: [], upper: null },
    cofactorAvailable: true,
  },
  {
    id: 'DET-R10',
    title: '2x2 with fractions',
    acs: ['DET-AC-01', 'DET-AC-10'],
    A: [['1/2', '1/3'], ['1/4', '1/5']],
    det: '1/60',
    verdict: 'invertible',
    rowReduction: {
      swaps: 0,
      singularColumn: null,
      ops: [{ kind: 'add', target: 2, source: 1, multiplier: '1/2' }],
      upper: [['1/2', '1/3'], ['0', '1/30']],
    },
    cofactorAvailable: true,
  },
  {
    id: 'DET-R11',
    title: '4x4 sparse (auto line = row 2)',
    acs: ['DET-AC-05', 'DET-AC-06', 'DET-AC-08'],
    A: [['1', '0', '2', '0'], ['0', '3', '0', '0'], ['4', '0', '5', '6'], ['0', '0', '7', '8']],
    det: '-198',
    verdict: 'invertible',
    rowReduction: {
      swaps: 0,
      singularColumn: null,
      ops: [
        { kind: 'add', target: 3, source: 1, multiplier: '4' },
        { kind: 'add', target: 4, source: 3, multiplier: '-7/3' },
      ],
      upper: [['1', '0', '2', '0'], ['0', '3', '0', '0'], ['0', '0', '-3', '6'], ['0', '0', '0', '22']],
    },
    cofactorAvailable: true,
    autoLine: 'r2',
  },
  {
    id: 'DET-R12',
    title: '3x3 where a column has the most zeros',
    acs: ['DET-AC-05', 'DET-AC-06', 'DET-AC-08'],
    A: [['1', '2', '3'], ['0', '4', '5'], ['0', '6', '7']],
    det: '-2',
    verdict: 'invertible',
    rowReduction: {
      swaps: 0,
      singularColumn: null,
      ops: [{ kind: 'add', target: 3, source: 2, multiplier: '3/2' }],
      upper: [['1', '2', '3'], ['0', '4', '5'], ['0', '0', '-1/2']],
    },
    cofactorAvailable: true,
    autoLine: 'c1',
  },
  {
    id: 'DET-R13',
    title: 'Row/column tie (row 3 vs column 1)',
    acs: ['DET-AC-05', 'DET-AC-08'],
    A: [['1', '2', '3'], ['0', '4', '5'], ['0', '0', '6']],
    det: '24',
    verdict: 'invertible',
    rowReduction: { swaps: 0, singularColumn: null, ops: [], upper: [['1', '2', '3'], ['0', '4', '5'], ['0', '0', '6']] },
    cofactorAvailable: true,
    autoLine: 'r3',
  },
  {
    id: 'DET-R14',
    title: 'Decimal entries',
    acs: ['DET-AC-01', 'UX-AC-03'],
    A: [['1/2', '2'], ['5/4', '3']],
    det: '-1',
    verdict: 'invertible',
    rowReduction: {
      swaps: 0,
      singularColumn: null,
      ops: [{ kind: 'add', target: 2, source: 1, multiplier: '5/2' }],
      upper: [['1/2', '2'], ['0', '-2']],
    },
    cofactorAvailable: true,
  },
];

export const MUL_CASES: readonly MulCase[] = [
  {
    id: 'MUL-R01',
    title: '2x3 . 3x2',
    acs: ['MUL-AC-01', 'MUL-AC-02', 'MUL-AC-04', 'MUL-AC-05', 'MUL-AC-06'],
    A: [['2', '-1', '0'], ['1', '3', '4']],
    B: [['3', '1'], ['4', '-2'], ['5', '0']],
    dims: { m: 2, n: 3, q: 3, p: 2 },
    product: [['2', '4'], ['35', '-5']],
    entrySteps: 4,
    rowSteps: 2,
  },
  {
    id: 'MUL-R02',
    title: '1x3 . 3x1 (dot product)',
    acs: ['MUL-AC-01', 'MUL-AC-02', 'MUL-AC-07'],
    A: [['1', '2', '3']],
    B: [['4'], ['5'], ['6']],
    dims: { m: 1, n: 3, q: 3, p: 1 },
    product: [['32']],
    entrySteps: 1,
    rowSteps: 1,
  },
  {
    id: 'MUL-R03',
    title: '3x1 . 1x3 (outer product)',
    acs: ['MUL-AC-01', 'MUL-AC-02', 'MUL-AC-04', 'MUL-AC-07'],
    A: [['1'], ['2'], ['3']],
    B: [['4', '5', '6']],
    dims: { m: 3, n: 1, q: 1, p: 3 },
    product: [['4', '5', '6'], ['8', '10', '12'], ['12', '15', '18']],
    entrySteps: 9,
    rowSteps: 3,
  },
  {
    id: 'MUL-R04',
    title: '3x2 . 3x2 (mismatch, B.A undefined)',
    acs: ['MUL-AC-03'],
    A: [['1', '2'], ['3', '4'], ['5', '6']],
    B: [['1', '0'], ['0', '1'], ['1', '1']],
    dims: { m: 3, n: 2, q: 3, p: 2 },
    product: null,
    reverseDefined: false,
  },
  {
    id: 'MUL-R05',
    title: '2x3 . 2x2 (mismatch, B.A defined)',
    acs: ['MUL-AC-03'],
    A: [['1', '2', '3'], ['4', '5', '6']],
    B: [['1', '2'], ['3', '4']],
    dims: { m: 2, n: 3, q: 2, p: 2 },
    product: null,
    reverseDefined: true,
    reverseProduct: [['9', '12', '15'], ['19', '26', '33']],
  },
  {
    id: 'MUL-R06',
    title: 'Fraction entries',
    acs: ['MUL-AC-01', 'MUL-AC-08'],
    A: [['1/2', '1/3'], ['2/3', '-1/4']],
    B: [['3/4', '2'], ['6', '-3/5']],
    dims: { m: 2, n: 2, q: 2, p: 2 },
    product: [['19/8', '4/5'], ['-1', '89/60']],
    entrySteps: 4,
    rowSteps: 2,
  },
  {
    id: 'MUL-R07',
    title: '2x2 . 2x2',
    acs: ['MUL-AC-01', 'MUL-AC-04', 'MUL-AC-06'],
    A: [['1', '2'], ['3', '4']],
    B: [['5', '6'], ['7', '8']],
    dims: { m: 2, n: 2, q: 2, p: 2 },
    product: [['19', '22'], ['43', '50']],
    entrySteps: 4,
    rowSteps: 2,
  },
  {
    id: 'MUL-R08',
    title: 'Identity . A',
    acs: ['MUL-AC-01'],
    A: [['1', '0', '0'], ['0', '1', '0'], ['0', '0', '1']],
    B: [['2', '-3', '1'], ['0', '4', '5'], ['7', '1/2', '-1']],
    dims: { m: 3, n: 3, q: 3, p: 3 },
    product: [['2', '-3', '1'], ['0', '4', '5'], ['7', '1/2', '-1']],
    entrySteps: 9,
    rowSteps: 3,
  },
  {
    id: 'MUL-R09',
    title: 'Zero . A',
    acs: ['MUL-AC-01'],
    A: [['0', '0'], ['0', '0']],
    B: [['3', '-1'], ['2', '5']],
    dims: { m: 2, n: 2, q: 2, p: 2 },
    product: [['0', '0'], ['0', '0']],
    entrySteps: 4,
    rowSteps: 2,
  },
  {
    id: 'MUL-R10',
    title: '5x5 . 5x5 (largest)',
    acs: ['MUL-AC-01', 'MUL-AC-04', 'MUL-AC-06', 'UX-AC-07', 'UX-AC-11'],
    A: [
      ['1', '-2', '3', '0', '4'],
      ['2', '1', '-1', '3', '0'],
      ['0', '5', '2', '-2', '1'],
      ['-3', '0', '1', '4', '2'],
      ['1', '1', '1', '1', '1'],
    ],
    B: [
      ['2', '0', '-1', '1', '3'],
      ['1', '4', '0', '-2', '1'],
      ['0', '-1', '3', '2', '0'],
      ['5', '2', '1', '0', '-1'],
      ['-1', '3', '2', '1', '4'],
    ],
    dims: { m: 5, n: 5, q: 5, p: 5 },
    product: [
      ['-4', '1', '16', '15', '17'],
      ['20', '11', '-2', '-2', '4'],
      ['-6', '17', '6', '-5', '11'],
      ['12', '13', '14', '1', '-5'],
      ['7', '8', '5', '2', '7'],
    ],
    entrySteps: 25,
    rowSteps: 5,
  },
  {
    id: 'MUL-R11',
    title: '1x1 . 1x1',
    acs: ['MUL-AC-01', 'MUL-AC-07'],
    A: [['3']],
    B: [['-4']],
    dims: { m: 1, n: 1, q: 1, p: 1 },
    product: [['-12']],
    entrySteps: 1,
    rowSteps: 1,
  },
  {
    id: 'MUL-R12',
    title: 'Rotation . scale',
    acs: ['MUL-AC-01'],
    A: [['0', '-1'], ['1', '0']],
    B: [['2', '0'], ['0', '3']],
    dims: { m: 2, n: 2, q: 2, p: 2 },
    product: [['0', '-3'], ['2', '0']],
    entrySteps: 4,
    rowSteps: 2,
  },
  {
    id: 'MUL-R13',
    title: 'Decimal entries',
    acs: ['MUL-AC-01', 'MUL-AC-08', 'UX-AC-03'],
    A: [['1/2', '3/2']],
    B: [['2'], ['1/4']],
    dims: { m: 1, n: 2, q: 2, p: 1 },
    product: [['11/8']],
    entrySteps: 1,
    rowSteps: 1,
  },
];

export const CP_CASES: readonly CpCase[] = [
  {
    id: 'CP-R01',
    title: '[[2,1],[1,2]]',
    acs: ['CP-AC-01', 'CP-AC-03', 'CP-AC-04', 'CP-AC-07'],
    A: [['2', '1'], ['1', '2']],
    n: 2,
    poly: ['1', '-4', '3'],
    monic: ['1', '-4', '3'],
    trace: '4',
    det: '3',
    eigenvalues: [{ value: '1', multiplicity: 1 }, { value: '3', multiplicity: 1 }],
    residual: ['1'],
    triangular: false,
  },
  {
    id: 'CP-R02',
    title: 'Rotation [[0,-1],[1,0]]',
    acs: ['CP-AC-01', 'CP-AC-05'],
    A: [['0', '-1'], ['1', '0']],
    n: 2,
    poly: ['1', '0', '1'],
    monic: ['1', '0', '1'],
    trace: '0',
    det: '1',
    eigenvalues: [],
    residual: ['1', '0', '1'],
    triangular: false,
    quadratic: { kind: 'complex', p: '0', q: '1' },
  },
  {
    id: 'CP-R03',
    title: 'Fibonacci [[1,1],[1,0]]',
    acs: ['CP-AC-01', 'CP-AC-05'],
    A: [['1', '1'], ['1', '0']],
    n: 2,
    poly: ['1', '-1', '-1'],
    monic: ['1', '-1', '-1'],
    trace: '1',
    det: '-1',
    eigenvalues: [],
    residual: ['1', '-1', '-1'],
    triangular: false,
    quadratic: { kind: 'real', p: '1/2', q: '√5/2' },
  },
  {
    id: 'CP-R04',
    title: '3x3 with a repeated root',
    acs: ['CP-AC-01', 'CP-AC-03', 'CP-AC-04'],
    A: [['4', '0', '1'], ['2', '3', '2'], ['1', '0', '4']],
    n: 3,
    poly: ['-1', '11', '-39', '45'],
    monic: ['1', '-11', '39', '-45'],
    trace: '11',
    det: '45',
    eigenvalues: [{ value: '3', multiplicity: 2 }, { value: '5', multiplicity: 1 }],
    residual: ['1'],
    triangular: false,
  },
  {
    id: 'CP-R05',
    title: '4x4 upper triangular',
    acs: ['CP-AC-01', 'CP-AC-04', 'CP-AC-08'],
    A: [['2', '1', '0', '3'], ['0', '-1', '4', '1'], ['0', '0', '2', '5'], ['0', '0', '0', '1/2']],
    n: 4,
    poly: ['1', '-7/2', '3/2', '4', '-2'],
    monic: ['1', '-7/2', '3/2', '4', '-2'],
    trace: '7/2',
    det: '-2',
    eigenvalues: [{ value: '-1', multiplicity: 1 }, { value: '1/2', multiplicity: 1 }, { value: '2', multiplicity: 2 }],
    residual: ['1'],
    triangular: true,
  },
  {
    id: 'CP-R06',
    title: '5x5 block triangular (repeated + irrational)',
    acs: ['CP-AC-01', 'CP-AC-04', 'CP-AC-05', 'CP-AC-07'],
    A: [
      ['2', '1', '0', '1', '0'],
      ['1', '2', '0', '0', '1'],
      ['0', '0', '1', '1', '0'],
      ['0', '0', '1', '0', '0'],
      ['0', '0', '0', '0', '3'],
    ],
    n: 5,
    poly: ['-1', '8', '-21', '17', '6', '-9'],
    monic: ['1', '-8', '21', '-17', '-6', '9'],
    trace: '8',
    det: '-9',
    eigenvalues: [{ value: '1', multiplicity: 1 }, { value: '3', multiplicity: 2 }],
    residual: ['1', '-1', '-1'],
    triangular: false,
    quadratic: { kind: 'real', p: '1/2', q: '√5/2' },
  },
  {
    id: 'CP-R07',
    title: '1x1',
    acs: ['CP-AC-01', 'CP-AC-07'],
    A: [['5']],
    n: 1,
    poly: ['-1', '5'],
    monic: ['1', '-5'],
    trace: '5',
    det: '5',
    eigenvalues: [{ value: '5', multiplicity: 1 }],
    residual: ['1'],
    triangular: true,
  },
  {
    id: 'CP-R08',
    title: 'Zero 3x3',
    acs: ['CP-AC-01', 'CP-AC-04'],
    A: [['0', '0', '0'], ['0', '0', '0'], ['0', '0', '0']],
    n: 3,
    poly: ['-1', '0', '0', '0'],
    monic: ['1', '0', '0', '0'],
    trace: '0',
    det: '0',
    eigenvalues: [{ value: '0', multiplicity: 3 }],
    residual: ['1'],
    triangular: true,
  },
  {
    id: 'CP-R09',
    title: 'Companion of x^3 - 2 (irreducible cubic)',
    acs: ['CP-AC-01', 'CP-AC-06'],
    A: [['0', '0', '2'], ['1', '0', '0'], ['0', '1', '0']],
    n: 3,
    poly: ['-1', '0', '0', '2'],
    monic: ['1', '0', '0', '-2'],
    trace: '0',
    det: '2',
    eigenvalues: [],
    residual: ['1', '0', '0', '-2'],
    triangular: false,
  },
  {
    id: 'CP-R10',
    title: '[[1,2],[1,1]] roots 1 +/- sqrt2',
    acs: ['CP-AC-01', 'CP-AC-05'],
    A: [['1', '2'], ['1', '1']],
    n: 2,
    poly: ['1', '-2', '-1'],
    monic: ['1', '-2', '-1'],
    trace: '2',
    det: '-1',
    eigenvalues: [],
    residual: ['1', '-2', '-1'],
    triangular: false,
    quadratic: { kind: 'real', p: '1', q: '√2' },
  },
  {
    id: 'CP-R11',
    title: 'Fraction entries',
    acs: ['CP-AC-01', 'CP-AC-04'],
    A: [['1/2', '1'], ['1/4', '1/2']],
    n: 2,
    poly: ['1', '-1', '0'],
    monic: ['1', '-1', '0'],
    trace: '1',
    det: '0',
    eigenvalues: [{ value: '0', multiplicity: 1 }, { value: '1', multiplicity: 1 }],
    residual: ['1'],
    triangular: false,
  },
  {
    id: 'CP-R12',
    title: '3x3 distinct integer roots',
    acs: ['CP-AC-01', 'CP-AC-03', 'CP-AC-04', 'CP-AC-08'],
    A: [['-1', '2', '-1'], ['-1', '2', '1'], ['4', '-4', '6']],
    n: 3,
    poly: ['-1', '7', '-14', '8'],
    monic: ['1', '-7', '14', '-8'],
    trace: '7',
    det: '8',
    eigenvalues: [{ value: '1', multiplicity: 1 }, { value: '2', multiplicity: 1 }, { value: '4', multiplicity: 1 }],
    residual: ['1'],
    triangular: false,
  },
  {
    id: 'CP-R13',
    title: '5x5 dense integer (largest)',
    acs: ['CP-AC-01', 'CP-AC-03', 'UX-AC-11'],
    A: [
      ['2', '-1', '0', '3', '1'],
      ['1', '0', '2', '-1', '4'],
      ['0', '3', '1', '2', '-2'],
      ['4', '1', '-1', '0', '3'],
      ['-2', '2', '3', '1', '0'],
    ],
    n: 5,
    poly: ['-1', '3', '15', '21', '-236', '112'],
    monic: ['1', '-3', '-15', '-21', '236', '-112'],
    trace: '3',
    det: '112',
    eigenvalues: [],
    residual: ['1', '-3', '-15', '-21', '236', '-112'],
    triangular: false,
  },
];

export const JF_CASES: readonly JfCase[] = [
  {
    id: 'JF-R01',
    title: 'Diagonalizable 2x2, distinct',
    acs: ['JF-AC-01', 'JF-AC-03', 'JF-AC-05', 'JF-AC-09', 'JF-AC-10'],
    A: [['4', '1'], ['2', '3']],
    n: 2,
    kind: 'ok',
    diagonalizable: true,
    defective: [],
    eigen: [
      {
        value: '2',
        algebraic: 1,
        geometric: 1,
        eigenvectors: [['-1', '2']],
        rankSequence: [1],
        blockSizes: [1],
      },
      {
        value: '5',
        algebraic: 1,
        geometric: 1,
        eigenvectors: [['1', '1']],
        rankSequence: [1],
        blockSizes: [1],
      },
    ],
    blocks: [{ eigenvalue: '2', size: 1 }, { eigenvalue: '5', size: 1 }],
    J: [['2', '0'], ['0', '5']],
    P: [['-1', '1'], ['2', '1']],
    Pinv: [['-1/3', '1/3'], ['2/3', '1/3']],
  },
  {
    id: 'JF-R02',
    title: 'Diagonalizable 3x3, distinct',
    acs: ['JF-AC-01', 'JF-AC-03', 'JF-AC-04', 'JF-AC-05', 'JF-AC-09'],
    A: [['-1', '2', '-1'], ['-1', '2', '1'], ['4', '-4', '6']],
    n: 3,
    kind: 'ok',
    diagonalizable: true,
    defective: [],
    eigen: [
      {
        value: '1',
        algebraic: 1,
        geometric: 1,
        eigenvectors: [['1', '1', '0']],
        rankSequence: [2],
        blockSizes: [1],
      },
      {
        value: '2',
        algebraic: 1,
        geometric: 1,
        eigenvectors: [['1', '2', '1']],
        rankSequence: [2],
        blockSizes: [1],
      },
      {
        value: '4',
        algebraic: 1,
        geometric: 1,
        eigenvectors: [['0', '1', '2']],
        rankSequence: [2],
        blockSizes: [1],
      },
    ],
    blocks: [{ eigenvalue: '1', size: 1 }, { eigenvalue: '2', size: 1 }, { eigenvalue: '4', size: 1 }],
    J: [['1', '0', '0'], ['0', '2', '0'], ['0', '0', '4']],
    P: [['1', '1', '0'], ['1', '2', '1'], ['0', '1', '2']],
    Pinv: [['3', '-2', '1'], ['-2', '2', '-1'], ['1', '-1', '1']],
  },
  {
    id: 'JF-R03',
    title: 'Repeated eigenvalue, still diagonalizable',
    acs: ['JF-AC-01', 'JF-AC-03', 'JF-AC-05', 'JF-AC-09'],
    A: [['4', '0', '1'], ['2', '3', '2'], ['1', '0', '4']],
    n: 3,
    kind: 'ok',
    diagonalizable: true,
    defective: [],
    eigen: [
      {
        value: '3',
        algebraic: 2,
        geometric: 2,
        eigenvectors: [['0', '1', '0'], ['-1', '0', '1']],
        rankSequence: [1],
        blockSizes: [1, 1],
      },
      {
        value: '5',
        algebraic: 1,
        geometric: 1,
        eigenvectors: [['1', '2', '1']],
        rankSequence: [2],
        blockSizes: [1],
      },
    ],
    blocks: [{ eigenvalue: '3', size: 1 }, { eigenvalue: '3', size: 1 }, { eigenvalue: '5', size: 1 }],
    J: [['3', '0', '0'], ['0', '3', '0'], ['0', '0', '5']],
    P: [['0', '-1', '1'], ['1', '0', '2'], ['0', '1', '1']],
    Pinv: [['-1', '1', '-1'], ['-1/2', '0', '1/2'], ['1/2', '0', '1/2']],
  },
  {
    id: 'JF-R04',
    title: 'Jordan block 2x2 [[1,1],[0,1]]',
    acs: ['JF-AC-02', 'JF-AC-03', 'JF-AC-04', 'JF-AC-05', 'JF-AC-06'],
    A: [['1', '1'], ['0', '1']],
    n: 2,
    kind: 'ok',
    diagonalizable: false,
    defective: ['1'],
    eigen: [
      {
        value: '1',
        algebraic: 2,
        geometric: 1,
        eigenvectors: [['1', '0']],
        rankSequence: [1, 0],
        blockSizes: [2],
      },
    ],
    blocks: [{ eigenvalue: '1', size: 2 }],
    J: [['1', '1'], ['0', '1']],
    P: [['1', '0'], ['0', '1']],
    Pinv: [['1', '0'], ['0', '1']],
  },
  {
    id: 'JF-R05',
    title: '3x3 single 3-block (lambda = 2)',
    acs: ['JF-AC-02', 'JF-AC-03', 'JF-AC-04', 'JF-AC-06'],
    A: [['1', '1', '0'], ['0', '2', '1'], ['1', '-1', '3']],
    n: 3,
    kind: 'ok',
    diagonalizable: false,
    defective: ['2'],
    eigen: [
      {
        value: '2',
        algebraic: 3,
        geometric: 1,
        eigenvectors: [['1', '1', '0']],
        rankSequence: [2, 1, 0],
        blockSizes: [3],
      },
    ],
    blocks: [{ eigenvalue: '2', size: 3 }],
    J: [['2', '1', '0'], ['0', '2', '1'], ['0', '0', '2']],
    P: [['1', '-1', '1'], ['1', '0', '0'], ['0', '1', '0']],
    Pinv: [['0', '1', '0'], ['0', '0', '1'], ['1', '-1', '1']],
  },
  {
    id: 'JF-R06',
    title: '4x4 blocks 2+1+1 (lambda = 3)',
    acs: ['JF-AC-02', 'JF-AC-04', 'JF-AC-05', 'JF-AC-06'],
    A: [['2', '2', '-2', '1'], ['0', '3', '0', '0'], ['0', '0', '3', '0'], ['-1', '2', '-2', '4']],
    n: 4,
    kind: 'ok',
    diagonalizable: false,
    defective: ['3'],
    eigen: [
      {
        value: '3',
        algebraic: 4,
        geometric: 3,
        eigenvectors: [['2', '1', '0', '0'], ['-2', '0', '1', '0'], ['1', '0', '0', '1']],
        rankSequence: [1, 0],
        blockSizes: [2, 1, 1],
      },
    ],
    blocks: [{ eigenvalue: '3', size: 2 }, { eigenvalue: '3', size: 1 }, { eigenvalue: '3', size: 1 }],
    J: [['3', '1', '0', '0'], ['0', '3', '0', '0'], ['0', '0', '3', '0'], ['0', '0', '0', '3']],
    P: [['-1', '1', '2', '-2'], ['0', '0', '1', '0'], ['0', '0', '0', '1'], ['-1', '0', '0', '0']],
    Pinv: [['0', '0', '0', '-1'], ['1', '-2', '2', '-1'], ['0', '1', '0', '0'], ['0', '0', '1', '0']],
  },
  {
    id: 'JF-R07',
    title: '4x4 blocks 2+2 (lambda = 1)',
    acs: ['JF-AC-02', 'JF-AC-04', 'JF-AC-06'],
    A: [['0', '2', '-2', '1'], ['-1', '2', '-1', '1'], ['-1', '1', '0', '1'], ['-1', '2', '-2', '2']],
    n: 4,
    kind: 'ok',
    diagonalizable: false,
    defective: ['1'],
    eigen: [
      {
        value: '1',
        algebraic: 4,
        geometric: 2,
        eigenvectors: [['0', '1', '1', '0'], ['1', '0', '0', '1']],
        rankSequence: [2, 0],
        blockSizes: [2, 2],
      },
    ],
    blocks: [{ eigenvalue: '1', size: 2 }, { eigenvalue: '1', size: 2 }],
    J: [['1', '1', '0', '0'], ['0', '1', '0', '0'], ['0', '0', '1', '1'], ['0', '0', '0', '1']],
    P: [['-1', '1', '2', '0'], ['-1', '0', '1', '1'], ['-1', '0', '1', '0'], ['-1', '0', '2', '0']],
    Pinv: [['0', '0', '-2', '1'], ['1', '0', '0', '-1'], ['0', '0', '-1', '1'], ['0', '1', '-1', '0']],
  },
  {
    id: 'JF-R08',
    title: 'Rotation [[0,-1],[1,0]] (unsupported)',
    acs: ['JF-AC-07'],
    A: [['0', '-1'], ['1', '0']],
    n: 2,
    kind: 'non-rational',
    poly: ['1', '0', '1'],
    rationalEigenvalues: [],
    residual: ['1', '0', '1'],
    distinct: true,
    quadratic: { kind: 'complex', p: '0', q: '1' },
  },
  {
    id: 'JF-R09',
    title: '3x3 with one 2-block + another eigenvalue',
    acs: ['JF-AC-02', 'JF-AC-04', 'JF-AC-06'],
    A: [['-1', '2', '-1'], ['0', '1', '1'], ['4', '-4', '5']],
    n: 3,
    kind: 'ok',
    diagonalizable: false,
    defective: ['1'],
    eigen: [
      {
        value: '1',
        algebraic: 2,
        geometric: 1,
        eigenvectors: [['1', '1', '0']],
        rankSequence: [2, 1],
        blockSizes: [2],
      },
      {
        value: '3',
        algebraic: 1,
        geometric: 1,
        eigenvectors: [['0', '1', '2']],
        rankSequence: [2],
        blockSizes: [1],
      },
    ],
    blocks: [{ eigenvalue: '1', size: 2 }, { eigenvalue: '3', size: 1 }],
    J: [['1', '1', '0'], ['0', '1', '0'], ['0', '0', '3']],
    P: [['1', '-1', '0'], ['1', '0', '1'], ['0', '1', '2']],
    Pinv: [['-1', '2', '-1'], ['-2', '2', '-1'], ['1', '-1', '1']],
  },
  {
    id: 'JF-R10',
    title: 'Nilpotent 3x3 (single 3-block, lambda = 0)',
    acs: ['JF-AC-02', 'JF-AC-06'],
    A: [['-1', '1', '0'], ['0', '0', '1'], ['1', '-1', '1']],
    n: 3,
    kind: 'ok',
    diagonalizable: false,
    defective: ['0'],
    eigen: [
      {
        value: '0',
        algebraic: 3,
        geometric: 1,
        eigenvectors: [['1', '1', '0']],
        rankSequence: [2, 1, 0],
        blockSizes: [3],
      },
    ],
    blocks: [{ eigenvalue: '0', size: 3 }],
    J: [['0', '1', '0'], ['0', '0', '1'], ['0', '0', '0']],
    P: [['1', '-1', '1'], ['1', '0', '0'], ['0', '1', '0']],
    Pinv: [['0', '1', '0'], ['0', '0', '1'], ['1', '-1', '1']],
  },
  {
    id: 'JF-R11',
    title: 'Scalar matrix 2I',
    acs: ['JF-AC-01', 'JF-AC-05'],
    A: [['2', '0', '0'], ['0', '2', '0'], ['0', '0', '2']],
    n: 3,
    kind: 'ok',
    diagonalizable: true,
    defective: [],
    eigen: [
      {
        value: '2',
        algebraic: 3,
        geometric: 3,
        eigenvectors: [['1', '0', '0'], ['0', '1', '0'], ['0', '0', '1']],
        rankSequence: [0],
        blockSizes: [1, 1, 1],
      },
    ],
    blocks: [{ eigenvalue: '2', size: 1 }, { eigenvalue: '2', size: 1 }, { eigenvalue: '2', size: 1 }],
    J: [['2', '0', '0'], ['0', '2', '0'], ['0', '0', '2']],
    P: [['1', '0', '0'], ['0', '1', '0'], ['0', '0', '1']],
    Pinv: [['1', '0', '0'], ['0', '1', '0'], ['0', '0', '1']],
  },
  {
    id: 'JF-R12',
    title: 'Already diagonal, ascending',
    acs: ['JF-AC-01', 'JF-AC-04'],
    A: [['-1', '0'], ['0', '3']],
    n: 2,
    kind: 'ok',
    diagonalizable: true,
    defective: [],
    eigen: [
      {
        value: '-1',
        algebraic: 1,
        geometric: 1,
        eigenvectors: [['1', '0']],
        rankSequence: [1],
        blockSizes: [1],
      },
      {
        value: '3',
        algebraic: 1,
        geometric: 1,
        eigenvectors: [['0', '1']],
        rankSequence: [1],
        blockSizes: [1],
      },
    ],
    blocks: [{ eigenvalue: '-1', size: 1 }, { eigenvalue: '3', size: 1 }],
    J: [['-1', '0'], ['0', '3']],
    P: [['1', '0'], ['0', '1']],
    Pinv: [['1', '0'], ['0', '1']],
  },
  {
    id: 'JF-R13',
    title: '1x1',
    acs: ['JF-AC-01'],
    A: [['7']],
    n: 1,
    kind: 'ok',
    diagonalizable: true,
    defective: [],
    eigen: [{ value: '7', algebraic: 1, geometric: 1, eigenvectors: [['1']], rankSequence: [0], blockSizes: [1] }],
    blocks: [{ eigenvalue: '7', size: 1 }],
    J: [['7']],
    P: [['1']],
    Pinv: [['1']],
  },
  {
    id: 'JF-R14',
    title: 'Irrational distinct [[1,1],[1,0]]',
    acs: ['JF-AC-07'],
    A: [['1', '1'], ['1', '0']],
    n: 2,
    kind: 'non-rational',
    poly: ['1', '-1', '-1'],
    rationalEigenvalues: [],
    residual: ['1', '-1', '-1'],
    distinct: true,
    quadratic: { kind: 'real', p: '1/2', q: '√5/2' },
  },
  {
    id: 'JF-R15',
    title: 'Repeated irrational (lambda^2-2)^2',
    acs: ['JF-AC-07'],
    A: [['0', '2', '0', '0'], ['1', '0', '0', '0'], ['0', '0', '0', '2'], ['0', '0', '1', '0']],
    n: 4,
    kind: 'non-rational',
    poly: ['1', '0', '-4', '0', '4'],
    rationalEigenvalues: [],
    residual: ['1', '0', '-4', '0', '4'],
    distinct: false,
  },
  {
    id: 'JF-R16',
    title: 'Mixed rational + complex',
    acs: ['JF-AC-07'],
    A: [['2', '0', '0'], ['0', '0', '-1'], ['0', '1', '0']],
    n: 3,
    kind: 'non-rational',
    poly: ['-1', '2', '-1', '2'],
    rationalEigenvalues: [{ value: '2', multiplicity: 1 }],
    residual: ['1', '0', '1'],
    distinct: true,
    quadratic: { kind: 'complex', p: '0', q: '1' },
  },
  {
    id: 'JF-R17',
    title: '4x4 blocks 2+1 (lambda = 2) and 1 (lambda = -1)',
    acs: ['JF-AC-02', 'JF-AC-04', 'JF-AC-06'],
    A: [['1', '2', '-2', '1'], ['0', '2', '0', '0'], ['3', '-3', '5', '-3'], ['5', '-4', '4', '-3']],
    n: 4,
    kind: 'ok',
    diagonalizable: false,
    defective: ['2'],
    eigen: [
      {
        value: '-1',
        algebraic: 1,
        geometric: 1,
        eigenvectors: [['0', '0', '1', '2']],
        rankSequence: [3],
        blockSizes: [1],
      },
      {
        value: '2',
        algebraic: 3,
        geometric: 2,
        eigenvectors: [['0', '1', '1', '0'], ['1', '0', '0', '1']],
        rankSequence: [2, 1],
        blockSizes: [2, 1],
      },
    ],
    blocks: [{ eigenvalue: '-1', size: 1 }, { eigenvalue: '2', size: 2 }, { eigenvalue: '2', size: 1 }],
    J: [['-1', '0', '0', '0'], ['0', '2', '1', '0'], ['0', '0', '2', '0'], ['0', '0', '0', '2']],
    P: [['0', '1', '1', '0'], ['0', '0', '1', '1'], ['1', '0', '0', '1'], ['2', '1', '0', '0']],
    Pinv: [['-1', '1', '-1', '1'], ['2', '-2', '2', '-1'], ['-1', '2', '-2', '1'], ['1', '-1', '2', '-1']],
  },
  {
    id: 'JF-R18',
    title: 'Singular diagonalizable [[1,1],[1,1]]',
    acs: ['JF-AC-01', 'JF-AC-09'],
    A: [['1', '1'], ['1', '1']],
    n: 2,
    kind: 'ok',
    diagonalizable: true,
    defective: [],
    eigen: [
      {
        value: '0',
        algebraic: 1,
        geometric: 1,
        eigenvectors: [['-1', '1']],
        rankSequence: [1],
        blockSizes: [1],
      },
      {
        value: '2',
        algebraic: 1,
        geometric: 1,
        eigenvectors: [['1', '1']],
        rankSequence: [1],
        blockSizes: [1],
      },
    ],
    blocks: [{ eigenvalue: '0', size: 1 }, { eigenvalue: '2', size: 1 }],
    J: [['0', '0'], ['0', '2']],
    P: [['-1', '1'], ['1', '1']],
    Pinv: [['-1/2', '1/2'], ['1/2', '1/2']],
  },
  {
    id: 'JF-R19',
    title: '4x4 distinct (largest)',
    acs: ['JF-AC-01', 'JF-AC-03', 'UX-AC-11'],
    A: [['-3', '4', '-4', '2'], ['1', '0', '2', '-1'], ['-1', '1', '1', '1'], ['-8', '8', '-8', '7']],
    n: 4,
    kind: 'ok',
    diagonalizable: true,
    defective: [],
    eigen: [
      {
        value: '-1',
        algebraic: 1,
        geometric: 1,
        eigenvectors: [['1', '0', '0', '1']],
        rankSequence: [3],
        blockSizes: [1],
      },
      {
        value: '1',
        algebraic: 1,
        geometric: 1,
        eigenvectors: [['1', '1', '0', '0']],
        rankSequence: [3],
        blockSizes: [1],
      },
      {
        value: '2',
        algebraic: 1,
        geometric: 1,
        eigenvectors: [['0', '1', '1', '0']],
        rankSequence: [3],
        blockSizes: [1],
      },
      {
        value: '3',
        algebraic: 1,
        geometric: 1,
        eigenvectors: [['0', '0', '1', '2']],
        rankSequence: [3],
        blockSizes: [1],
      },
    ],
    blocks: [
      { eigenvalue: '-1', size: 1 },
      { eigenvalue: '1', size: 1 },
      { eigenvalue: '2', size: 1 },
      { eigenvalue: '3', size: 1 },
    ],
    J: [['-1', '0', '0', '0'], ['0', '1', '0', '0'], ['0', '0', '2', '0'], ['0', '0', '0', '3']],
    P: [['1', '1', '0', '0'], ['0', '1', '1', '0'], ['0', '0', '1', '1'], ['1', '0', '0', '2']],
    Pinv: [['2', '-2', '2', '-1'], ['-1', '2', '-2', '1'], ['1', '-1', '2', '-1'], ['-1', '1', '-1', '1']],
  },
  {
    id: 'JF-R20',
    title: 'Already diagonal, not ascending',
    acs: ['JF-AC-01', 'JF-AC-04'],
    A: [['3', '0'], ['0', '-1']],
    n: 2,
    kind: 'ok',
    diagonalizable: true,
    defective: [],
    eigen: [
      {
        value: '-1',
        algebraic: 1,
        geometric: 1,
        eigenvectors: [['0', '1']],
        rankSequence: [1],
        blockSizes: [1],
      },
      {
        value: '3',
        algebraic: 1,
        geometric: 1,
        eigenvectors: [['1', '0']],
        rankSequence: [1],
        blockSizes: [1],
      },
    ],
    blocks: [{ eigenvalue: '-1', size: 1 }, { eigenvalue: '3', size: 1 }],
    J: [['-1', '0'], ['0', '3']],
    P: [['0', '1'], ['1', '0']],
    Pinv: [['0', '1'], ['1', '0']],
  },
];

export const GS_CASES: readonly GsCase[] = [
  {
    id: 'GS-R01',
    title: '(1,1,0),(1,0,1),(0,1,1)',
    acs: ['GS-AC-01', 'GS-AC-02', 'GS-AC-03', 'GS-AC-07', 'GS-AC-08', 'GS-AC-09'],
    vectors: [['1', '1', '0'], ['1', '0', '1'], ['0', '1', '1']],
    n: 3,
    k: 3,
    trace: [
      { index: 1, zeroInput: false, dependent: false, projections: [], u: ['1', '1', '0'] },
      {
        index: 2,
        zeroInput: false,
        dependent: false,
        projections: [{ onto: 1, dotVU: '1', dotUU: '2', coef: '1/2' }],
        u: ['1/2', '-1/2', '1'],
      },
      {
        index: 3,
        zeroInput: false,
        dependent: false,
        projections: [
          { onto: 1, dotVU: '1', dotUU: '2', coef: '1/2' },
          { onto: 2, dotVU: '1/2', dotUU: '3/2', coef: '1/3' },
        ],
        u: ['-2/3', '2/3', '2/3'],
      },
    ],
    basis: [
      { uInt: ['1', '1', '0'], normSq: '2', norm: '√2', scale: '√2/2', unit: ['√2/2', '√2/2', '0'] },
      { uInt: ['1', '-1', '2'], normSq: '6', norm: '√6', scale: '√6/6', unit: ['√6/6', '-√6/6', '√6/3'] },
      { uInt: ['-1', '1', '1'], normSq: '3', norm: '√3', scale: '√3/3', unit: ['-√3/3', '√3/3', '√3/3'] },
    ],
    discarded: [],
    rank: 3,
  },
  {
    id: 'GS-R02',
    title: '2D pair with rational norms',
    acs: ['GS-AC-01', 'GS-AC-02', 'GS-AC-03', 'GS-AC-08'],
    vectors: [['3', '4'], ['1', '0']],
    n: 2,
    k: 2,
    trace: [
      { index: 1, zeroInput: false, dependent: false, projections: [], u: ['3', '4'] },
      {
        index: 2,
        zeroInput: false,
        dependent: false,
        projections: [{ onto: 1, dotVU: '3', dotUU: '25', coef: '3/25' }],
        u: ['16/25', '-12/25'],
      },
    ],
    basis: [
      { uInt: ['3', '4'], normSq: '25', norm: '5', scale: '1/5', unit: ['3/5', '4/5'] },
      { uInt: ['4', '-3'], normSq: '25', norm: '5', scale: '1/5', unit: ['4/5', '-3/5'] },
    ],
    discarded: [],
    rank: 2,
  },
  {
    id: 'GS-R03',
    title: '2D pair with surd norms',
    acs: ['GS-AC-01', 'GS-AC-02', 'GS-AC-06'],
    vectors: [['1', '2'], ['2', '1']],
    n: 2,
    k: 2,
    trace: [
      { index: 1, zeroInput: false, dependent: false, projections: [], u: ['1', '2'] },
      {
        index: 2,
        zeroInput: false,
        dependent: false,
        projections: [{ onto: 1, dotVU: '4', dotUU: '5', coef: '4/5' }],
        u: ['6/5', '-3/5'],
      },
    ],
    basis: [
      { uInt: ['1', '2'], normSq: '5', norm: '√5', scale: '√5/5', unit: ['√5/5', '2√5/5'] },
      { uInt: ['2', '-1'], normSq: '5', norm: '√5', scale: '√5/5', unit: ['2√5/5', '-√5/5'] },
    ],
    discarded: [],
    rank: 2,
  },
  {
    id: 'GS-R04',
    title: 'Dependent set in Q3 (last vector)',
    acs: ['GS-AC-01', 'GS-AC-02', 'GS-AC-04'],
    vectors: [['1', '0', '1'], ['0', '1', '1'], ['1', '1', '2']],
    n: 3,
    k: 3,
    trace: [
      { index: 1, zeroInput: false, dependent: false, projections: [], u: ['1', '0', '1'] },
      {
        index: 2,
        zeroInput: false,
        dependent: false,
        projections: [{ onto: 1, dotVU: '1', dotUU: '2', coef: '1/2' }],
        u: ['-1/2', '1', '1/2'],
      },
      {
        index: 3,
        zeroInput: false,
        dependent: true,
        projections: [{ onto: 1, dotVU: '3', dotUU: '2', coef: '3/2' }, { onto: 2, dotVU: '3/2', dotUU: '3/2', coef: '1' }],
        u: ['0', '0', '0'],
      },
    ],
    basis: [
      { uInt: ['1', '0', '1'], normSq: '2', norm: '√2', scale: '√2/2', unit: ['√2/2', '0', '√2/2'] },
      { uInt: ['-1', '2', '1'], normSq: '6', norm: '√6', scale: '√6/6', unit: ['-√6/6', '√6/3', '√6/6'] },
    ],
    discarded: [3],
    rank: 2,
  },
  {
    id: 'GS-R05',
    title: 'Dependent set in Q3 (second vector)',
    acs: ['GS-AC-01', 'GS-AC-02', 'GS-AC-04'],
    vectors: [['1', '2', '3'], ['2', '4', '6'], ['1', '0', '1']],
    n: 3,
    k: 3,
    trace: [
      { index: 1, zeroInput: false, dependent: false, projections: [], u: ['1', '2', '3'] },
      {
        index: 2,
        zeroInput: false,
        dependent: true,
        projections: [{ onto: 1, dotVU: '28', dotUU: '14', coef: '2' }],
        u: ['0', '0', '0'],
      },
      {
        index: 3,
        zeroInput: false,
        dependent: false,
        projections: [{ onto: 1, dotVU: '4', dotUU: '14', coef: '2/7' }],
        u: ['5/7', '-4/7', '1/7'],
      },
    ],
    basis: [
      {
        uInt: ['1', '2', '3'],
        normSq: '14',
        norm: '√14',
        scale: '√14/14',
        unit: ['√14/14', '√14/7', '3√14/14'],
      },
      {
        uInt: ['5', '-4', '1'],
        normSq: '42',
        norm: '√42',
        scale: '√42/42',
        unit: ['5√42/42', '-2√42/21', '√42/42'],
      },
    ],
    discarded: [2],
    rank: 2,
  },
  {
    id: 'GS-R06',
    title: 'k > n: three vectors in Q2',
    acs: ['GS-AC-01', 'GS-AC-02', 'GS-AC-04'],
    vectors: [['1', '2'], ['3', '4'], ['5', '6']],
    n: 2,
    k: 3,
    trace: [
      { index: 1, zeroInput: false, dependent: false, projections: [], u: ['1', '2'] },
      {
        index: 2,
        zeroInput: false,
        dependent: false,
        projections: [{ onto: 1, dotVU: '11', dotUU: '5', coef: '11/5' }],
        u: ['4/5', '-2/5'],
      },
      {
        index: 3,
        zeroInput: false,
        dependent: true,
        projections: [
          { onto: 1, dotVU: '17', dotUU: '5', coef: '17/5' },
          { onto: 2, dotVU: '8/5', dotUU: '4/5', coef: '2' },
        ],
        u: ['0', '0'],
      },
    ],
    basis: [
      { uInt: ['1', '2'], normSq: '5', norm: '√5', scale: '√5/5', unit: ['√5/5', '2√5/5'] },
      { uInt: ['2', '-1'], normSq: '5', norm: '√5', scale: '√5/5', unit: ['2√5/5', '-√5/5'] },
    ],
    discarded: [3],
    rank: 2,
  },
  {
    id: 'GS-R07',
    title: 'All-zero input',
    acs: ['GS-AC-05'],
    vectors: [['0', '0', '0'], ['0', '0', '0'], ['0', '0', '0']],
    n: 3,
    k: 3,
    trace: [
      { index: 1, zeroInput: true, dependent: true, projections: [], u: ['0', '0', '0'] },
      { index: 2, zeroInput: true, dependent: true, projections: [], u: ['0', '0', '0'] },
      { index: 3, zeroInput: true, dependent: true, projections: [], u: ['0', '0', '0'] },
    ],
    basis: [],
    discarded: [1, 2, 3],
    rank: 0,
  },
  {
    id: 'GS-R08',
    title: 'Already orthogonal',
    acs: ['GS-AC-01', 'GS-AC-02', 'GS-AC-03'],
    vectors: [['1', '1', '0'], ['1', '-1', '0'], ['0', '0', '2']],
    n: 3,
    k: 3,
    trace: [
      { index: 1, zeroInput: false, dependent: false, projections: [], u: ['1', '1', '0'] },
      {
        index: 2,
        zeroInput: false,
        dependent: false,
        projections: [{ onto: 1, dotVU: '0', dotUU: '2', coef: '0' }],
        u: ['1', '-1', '0'],
      },
      {
        index: 3,
        zeroInput: false,
        dependent: false,
        projections: [{ onto: 1, dotVU: '0', dotUU: '2', coef: '0' }, { onto: 2, dotVU: '0', dotUU: '2', coef: '0' }],
        u: ['0', '0', '2'],
      },
    ],
    basis: [
      { uInt: ['1', '1', '0'], normSq: '2', norm: '√2', scale: '√2/2', unit: ['√2/2', '√2/2', '0'] },
      { uInt: ['1', '-1', '0'], normSq: '2', norm: '√2', scale: '√2/2', unit: ['√2/2', '-√2/2', '0'] },
      { uInt: ['0', '0', '1'], normSq: '1', norm: '1', scale: '1', unit: ['0', '0', '1'] },
    ],
    discarded: [],
    rank: 3,
  },
  {
    id: 'GS-R09',
    title: 'Already orthonormal',
    acs: ['GS-AC-01', 'GS-AC-02'],
    vectors: [['3/5', '4/5'], ['-4/5', '3/5']],
    n: 2,
    k: 2,
    trace: [
      { index: 1, zeroInput: false, dependent: false, projections: [], u: ['3/5', '4/5'] },
      {
        index: 2,
        zeroInput: false,
        dependent: false,
        projections: [{ onto: 1, dotVU: '0', dotUU: '1', coef: '0' }],
        u: ['-4/5', '3/5'],
      },
    ],
    basis: [
      { uInt: ['3', '4'], normSq: '25', norm: '5', scale: '1/5', unit: ['3/5', '4/5'] },
      { uInt: ['-4', '3'], normSq: '25', norm: '5', scale: '1/5', unit: ['-4/5', '3/5'] },
    ],
    discarded: [],
    rank: 2,
  },
  {
    id: 'GS-R10',
    title: '5 vectors in Q5',
    acs: ['GS-AC-01', 'GS-AC-02', 'GS-AC-07', 'GS-AC-08', 'UX-AC-11'],
    vectors: [
      ['1', '1', '1', '1', '1'],
      ['1', '1', '1', '1', '0'],
      ['1', '1', '1', '0', '0'],
      ['1', '1', '0', '0', '0'],
      ['1', '0', '0', '0', '0'],
    ],
    n: 5,
    k: 5,
    trace: [
      { index: 1, zeroInput: false, dependent: false, projections: [], u: ['1', '1', '1', '1', '1'] },
      {
        index: 2,
        zeroInput: false,
        dependent: false,
        projections: [{ onto: 1, dotVU: '4', dotUU: '5', coef: '4/5' }],
        u: ['1/5', '1/5', '1/5', '1/5', '-4/5'],
      },
      {
        index: 3,
        zeroInput: false,
        dependent: false,
        projections: [
          { onto: 1, dotVU: '3', dotUU: '5', coef: '3/5' },
          { onto: 2, dotVU: '3/5', dotUU: '4/5', coef: '3/4' },
        ],
        u: ['1/4', '1/4', '1/4', '-3/4', '0'],
      },
      {
        index: 4,
        zeroInput: false,
        dependent: false,
        projections: [
          { onto: 1, dotVU: '2', dotUU: '5', coef: '2/5' },
          { onto: 2, dotVU: '2/5', dotUU: '4/5', coef: '1/2' },
          { onto: 3, dotVU: '1/2', dotUU: '3/4', coef: '2/3' },
        ],
        u: ['1/3', '1/3', '-2/3', '0', '0'],
      },
      {
        index: 5,
        zeroInput: false,
        dependent: false,
        projections: [
          { onto: 1, dotVU: '1', dotUU: '5', coef: '1/5' },
          { onto: 2, dotVU: '1/5', dotUU: '4/5', coef: '1/4' },
          { onto: 3, dotVU: '1/4', dotUU: '3/4', coef: '1/3' },
          { onto: 4, dotVU: '1/3', dotUU: '2/3', coef: '1/2' },
        ],
        u: ['1/2', '-1/2', '0', '0', '0'],
      },
    ],
    basis: [
      {
        uInt: ['1', '1', '1', '1', '1'],
        normSq: '5',
        norm: '√5',
        scale: '√5/5',
        unit: ['√5/5', '√5/5', '√5/5', '√5/5', '√5/5'],
      },
      {
        uInt: ['1', '1', '1', '1', '-4'],
        normSq: '20',
        norm: '2√5',
        scale: '√5/10',
        unit: ['√5/10', '√5/10', '√5/10', '√5/10', '-2√5/5'],
      },
      {
        uInt: ['1', '1', '1', '-3', '0'],
        normSq: '12',
        norm: '2√3',
        scale: '√3/6',
        unit: ['√3/6', '√3/6', '√3/6', '-√3/2', '0'],
      },
      {
        uInt: ['1', '1', '-2', '0', '0'],
        normSq: '6',
        norm: '√6',
        scale: '√6/6',
        unit: ['√6/6', '√6/6', '-√6/3', '0', '0'],
      },
      {
        uInt: ['1', '-1', '0', '0', '0'],
        normSq: '2',
        norm: '√2',
        scale: '√2/2',
        unit: ['√2/2', '-√2/2', '0', '0', '0'],
      },
    ],
    discarded: [],
    rank: 5,
  },
  {
    id: 'GS-R11',
    title: 'n = 1, negative',
    acs: ['GS-AC-01', 'GS-AC-02'],
    vectors: [['-3']],
    n: 1,
    k: 1,
    trace: [{ index: 1, zeroInput: false, dependent: false, projections: [], u: ['-3'] }],
    basis: [{ uInt: ['-1'], normSq: '1', norm: '1', scale: '1', unit: ['-1'] }],
    discarded: [],
    rank: 1,
  },
  {
    id: 'GS-R12',
    title: 'n = 1, two vectors',
    acs: ['GS-AC-02', 'GS-AC-04'],
    vectors: [['-3'], ['5']],
    n: 1,
    k: 2,
    trace: [
      { index: 1, zeroInput: false, dependent: false, projections: [], u: ['-3'] },
      {
        index: 2,
        zeroInput: false,
        dependent: true,
        projections: [{ onto: 1, dotVU: '-15', dotUU: '9', coef: '-5/3' }],
        u: ['0'],
      },
    ],
    basis: [{ uInt: ['-1'], normSq: '1', norm: '1', scale: '1', unit: ['-1'] }],
    discarded: [2],
    rank: 1,
  },
  {
    id: 'GS-R13',
    title: 'First vector zero',
    acs: ['GS-AC-01', 'GS-AC-02', 'GS-AC-04'],
    vectors: [['0', '0', '0'], ['1', '2', '2'], ['2', '0', '1']],
    n: 3,
    k: 3,
    trace: [
      { index: 1, zeroInput: true, dependent: true, projections: [], u: ['0', '0', '0'] },
      { index: 2, zeroInput: false, dependent: false, projections: [], u: ['1', '2', '2'] },
      {
        index: 3,
        zeroInput: false,
        dependent: false,
        projections: [{ onto: 1, dotVU: '4', dotUU: '9', coef: '4/9' }],
        u: ['14/9', '-8/9', '1/9'],
      },
    ],
    basis: [
      { uInt: ['1', '2', '2'], normSq: '9', norm: '3', scale: '1/3', unit: ['1/3', '2/3', '2/3'] },
      {
        uInt: ['14', '-8', '1'],
        normSq: '261',
        norm: '3√29',
        scale: '√29/87',
        unit: ['14√29/87', '-8√29/87', '√29/87'],
      },
    ],
    discarded: [1],
    rank: 2,
  },
  {
    id: 'GS-R14',
    title: '4D input (component view)',
    acs: ['GS-AC-01', 'GS-AC-02', 'GS-AC-08'],
    vectors: [['1', '1', '1', '1'], ['1', '2', '3', '4'], ['1', '0', '0', '0']],
    n: 4,
    k: 3,
    trace: [
      { index: 1, zeroInput: false, dependent: false, projections: [], u: ['1', '1', '1', '1'] },
      {
        index: 2,
        zeroInput: false,
        dependent: false,
        projections: [{ onto: 1, dotVU: '10', dotUU: '4', coef: '5/2' }],
        u: ['-3/2', '-1/2', '1/2', '3/2'],
      },
      {
        index: 3,
        zeroInput: false,
        dependent: false,
        projections: [
          { onto: 1, dotVU: '1', dotUU: '4', coef: '1/4' },
          { onto: 2, dotVU: '-3/2', dotUU: '5', coef: '-3/10' },
        ],
        u: ['3/10', '-2/5', '-1/10', '1/5'],
      },
    ],
    basis: [
      { uInt: ['1', '1', '1', '1'], normSq: '4', norm: '2', scale: '1/2', unit: ['1/2', '1/2', '1/2', '1/2'] },
      {
        uInt: ['-3', '-1', '1', '3'],
        normSq: '20',
        norm: '2√5',
        scale: '√5/10',
        unit: ['-3√5/10', '-√5/10', '√5/10', '3√5/10'],
      },
      {
        uInt: ['3', '-4', '-1', '2'],
        normSq: '30',
        norm: '√30',
        scale: '√30/30',
        unit: ['√30/10', '-2√30/15', '-√30/30', '√30/15'],
      },
    ],
    discarded: [],
    rank: 3,
  },
  {
    id: 'GS-R15',
    title: 'Norm with square factor (5 sqrt2)',
    acs: ['GS-AC-02', 'GS-AC-06'],
    vectors: [['1', '7'], ['1', '0']],
    n: 2,
    k: 2,
    trace: [
      { index: 1, zeroInput: false, dependent: false, projections: [], u: ['1', '7'] },
      {
        index: 2,
        zeroInput: false,
        dependent: false,
        projections: [{ onto: 1, dotVU: '1', dotUU: '50', coef: '1/50' }],
        u: ['49/50', '-7/50'],
      },
    ],
    basis: [
      { uInt: ['1', '7'], normSq: '50', norm: '5√2', scale: '√2/10', unit: ['√2/10', '7√2/10'] },
      { uInt: ['7', '-1'], normSq: '50', norm: '5√2', scale: '√2/10', unit: ['7√2/10', '-√2/10'] },
    ],
    discarded: [],
    rank: 2,
  },
  {
    id: 'GS-R16',
    title: 'Fraction entries',
    acs: ['GS-AC-01', 'GS-AC-02', 'GS-AC-03'],
    vectors: [['1/2', '1/2', '0'], ['0', '1/3', '1/3']],
    n: 3,
    k: 2,
    trace: [
      { index: 1, zeroInput: false, dependent: false, projections: [], u: ['1/2', '1/2', '0'] },
      {
        index: 2,
        zeroInput: false,
        dependent: false,
        projections: [{ onto: 1, dotVU: '1/6', dotUU: '1/2', coef: '1/3' }],
        u: ['-1/6', '1/6', '1/3'],
      },
    ],
    basis: [
      { uInt: ['1', '1', '0'], normSq: '2', norm: '√2', scale: '√2/2', unit: ['√2/2', '√2/2', '0'] },
      { uInt: ['-1', '1', '2'], normSq: '6', norm: '√6', scale: '√6/6', unit: ['-√6/6', '√6/6', '√6/3'] },
    ],
    discarded: [],
    rank: 2,
  },
];

/** Every reference case, by feature. */
export const REFERENCE_CASES = {
  DET: DET_CASES,
  MUL: MUL_CASES,
  CP: CP_CASES,
  JF: JF_CASES,
  GS: GS_CASES,
} as const;

/** Look up a case by ID (throws on unknown IDs so typos fail loudly in tests). */
export function referenceCase<T extends { id: string }>(cases: readonly T[], id: string): T {
  const c = cases.find((x) => x.id === id);
  if (!c) throw new Error(`Unknown reference case ${id}`);
  return c;
}
