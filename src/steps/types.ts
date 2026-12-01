/**
 * The shared Step model (DESIGN §2.1). Every feature algorithm produces `Step[]`; the
 * Step Viewer is a pure renderer of `steps[i]`. Steps are plain serialisable data:
 * no Fractions, no DOM, no functions — values are already formatted strings.
 */

/** Cell roles (DESIGN §2.2). Fill precedence: pivot > result > current > changed > operand > eliminated. */
export type Role = 'pivot' | 'result' | 'current' | 'changed' | 'operand' | 'eliminated' | 'zero' | 'placeholder' | 'free';

export const ROLE_PRECEDENCE: readonly Role[] = [
  'pivot',
  'result',
  'current',
  'changed',
  'operand',
  'eliminated',
  'free',
  'zero',
  'placeholder',
];

/** Plain-language role names, used in cell aria-labels and the legend. */
export const ROLE_LABELS: Record<Role, string> = {
  pivot: 'pivot',
  result: 'result',
  current: 'in use',
  changed: 'changed',
  operand: 'operand',
  eliminated: 'struck out',
  zero: 'zero',
  placeholder: 'not yet computed',
  free: 'free variable',
};

export interface CellView {
  /** Stable identity across steps, e.g. "A:1:2". Drives FLIP / value-change animation. */
  key: string;
  /** Display text ("3/4", "2 − λ", "√2/2"). Use U+2212 for minus. Never a float. */
  value: string;
  roles: Role[];
  /** Operand pairing badge (1, 2, 3…) for matched aᵢₖ ↔ bₖⱼ (DESIGN §2.2 operand). */
  badge?: number;
  /** Small tag under/over the cell, e.g. "free". */
  tag?: string;
  /** Spoken value override for screen readers (defaults to `value`). */
  speech?: string;
}

export type MatrixDecoration = 'brackets' | 'det-bars' | 'none';

export interface MatrixView {
  /** Stable identity across steps (e.g. "A", "B", "C", "minor:0:1"). */
  key: string;
  /** KaTeX label above the matrix: "A", "A - \\lambda I", "P^{-1}". */
  label?: string;
  /** Plain-text name for screen readers ("Matrix A"). Defaults to the key. */
  ariaName?: string;
  cells: CellView[][];
  decoration?: MatrixDecoration;
  /** Cell size variant (DESIGN §2.3). */
  size?: 'default' | 'compact' | 'wide';
  /** CSS grid-area name inside a step's stage layout (e.g. the multiplication "falk" layout). */
  area?: string;
  /** Column headers (KaTeX), e.g. λ chips above the columns of P. */
  columnHeaders?: string[];
  /** Vertical separator after this many columns (augmented matrices [A | b]). */
  augmentAfter?: number;
  /**
   * Outlined rectangular regions (0-based, inclusive), e.g. Jordan blocks (`.jordan-block`
   * look: tone 'result'), a minor, the active part of an augmented matrix. Decorative:
   * describe them in the narration too.
   */
  regions?: MatrixRegion[];
}

export interface MatrixRegion {
  /** First/last row and column, inclusive. */
  rows: [number, number];
  cols: [number, number];
  tone?: 'result' | 'pivot' | 'current' | 'changed';
  /** Short plain-text label shown above the region (e.g. "J₂(3)"). */
  label?: string;
}

/** Stage items between matrices, e.g. operators `·`, `=`, `→`, `~`. */
export interface StageOperator {
  key: string;
  /** Plain text or KaTeX (when `tex` is true). */
  text: string;
  tex?: boolean;
  area?: string;
}

export type Annotation =
  /** Row operation pill to the right of a row, with an optional arrow from the source row. */
  | { kind: 'rowop'; matrixKey: string; targetRow: number; sourceRow?: number; tex: string }
  /** Highlight band beside a row / above a column (DESIGN `.band--row` / `.band--col`). */
  | { kind: 'band'; matrixKey: string; axis: 'row' | 'col'; index: number }
  /** Chip shown above the stage (factor tracker, sign chips, eigenvalue chips…). */
  | { kind: 'chip'; tex: string; tone?: 'neutral' | 'pivot' | 'result' | 'changed' | 'current' | 'warning'; label?: string }
  /** Callout under the stage (info / warning / success / error). */
  | { kind: 'callout'; tone: 'info' | 'warning' | 'success' | 'error'; text: string }
  /** Checkerboard sign overlay (+ − +) on a square matrix (cofactor expansion). */
  | { kind: 'sign-pattern'; matrixKey: string };

/**
 * Feature-specific stage content rendered by a custom renderer registered with the
 * Step Viewer (`customRenderers[kind]`), e.g. Gram–Schmidt vector diagram, cofactor
 * expansion tree, polynomial term table, Jordan chain diagram. `data` must be plain JSON.
 */
export interface CustomBlock {
  key: string;
  kind: string;
  data: unknown;
  /** 'stage' (default) renders inside the stage; 'explain' renders inside the explanation panel. */
  placement?: 'stage' | 'explain';
  area?: string;
}

export type StageItem = MatrixView | StageOperator;

export function isOperator(item: StageItem): item is StageOperator {
  return 'text' in item && !('cells' in item);
}

export interface Step {
  /** Unique within a step list. */
  id: string;
  /** Short title, ≤ 48 chars: "Row 2 × Column 1". */
  title: string;
  /** Plain text read by aria-live. No LaTeX, no symbols: "times", "minus", "lambda". */
  narration: string;
  /** Visible explanation text (plain, may differ from narration). Defaults to narration. */
  explanation?: string;
  /** KaTeX source for the formula in the explanation panel (display mode). */
  explanationTex?: string;
  /** What is on stage, left to right (matrices and operators). */
  matrices: StageItem[];
  /** Optional CSS class added to the stage for feature layouts (e.g. "stage--falk"). */
  layout?: string;
  annotations?: Annotation[];
  custom?: CustomBlock[];
  /** "So far" box content. */
  result?: { label: string; tex: string };
  /** Phase name for the timeline: "Eigenvalues", "P", ... Consecutive equal groups merge. */
  group?: string;
  /** Optional 2–4 sentence "Why?" note (DESIGN §2.7). */
  why?: string;
  /** Marks the final result step (final result card styling). */
  final?: boolean;
  /** Compound step (row op ghost + value change): allows up to 900 ms transition. */
  compound?: boolean;
}

/** What a feature's compute function returns. */
export type ComputeResult = { ok: true; steps: Step[] } | { ok: false; message: string; detail?: string };
