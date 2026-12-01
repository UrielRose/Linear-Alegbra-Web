# Architecture: Linear Algebra Visualized

| | |
|---|---|
| Owner | Tech Lead |
| Status | v1.0. This is the foundation that all feature work packages build on |
| Inputs | `Instructions.md`, `docs/PRD.md` (product, authoritative on *what*), `docs/DESIGN.md` (UI/UX, authoritative on *how it looks*) |

This document says how the code is organised, which contracts every feature must respect,
and how the five features are split into independent work packages (§9). Where the PRD and
DESIGN disagree, §10 records the decision. The PRD wins on scope and behaviour, and DESIGN
wins on visuals.

---

## 1. Stack

| Concern | Choice | Why |
|---|---|---|
| Language | **TypeScript 6, `strict`** + `noUncheckedIndexedAccess`, `verbatimModuleSyntax` | Exact-math code is easy to get subtly wrong; the types catch index and nullability bugs. |
| Build | **Vite 8**, multi-page static build, `base: './'` | One HTML page per feature (DESIGN §1). Static files deploy anywhere (GitHub Pages), with no backend (PRD UX-15). |
| UI | **Vanilla DOM + small helpers** (`src/ui/dom.ts`), no framework | The viewer is a pure renderer of plain data. FLIP animation needs direct control of the DOM. Small bundle. |
| Math typesetting | **KaTeX** (npm, bundled CSS and fonts, no CDN) | DESIGN §4.1. `htmlAndMathml` output for screen readers; `trust` limited to `\htmlClass`. |
| Fonts | `@fontsource-variable/inter`, `@fontsource/stix-two-text` (bundled) | Self-hosted per DESIGN §4.1. No requests to other origins (UX-AC-12). |
| Numbers | Own **BigInt `Fraction`**, `Surd`, `Polynomial` (`src/core`) | PRD §4: exact rationals, exact surds, never floats. |
| Unit tests | **Vitest** (node env; `jsdom` per file for UI) | Fast, and uses the same Vite config. |
| System tests | **Playwright** (Chromium, desktop + 360 px projects) + **axe-core** | PRD UX-AC-01…12 are browser behaviours. |
| Lint | ESLint 10 flat config + typescript-eslint | Includes a **no-float rule** for math code (see §3). |
| CI | GitHub Actions (`.github/workflows/ci.yml`) | lint → typecheck → unit (coverage) → build → e2e. |

npm scripts: `dev`, `build`, `preview`, `lint`, `typecheck`, `test`, `test:coverage`, `test:e2e`.

---

## 2. Folder layout

```
index.html  multiply.html  determinant.html  charpoly.html  jordan.html  gram-schmidt.html
demo.html                      # foundation reference demo, built only with LA_DEMO=1 (e2e)
src/
  core/                        # exact math. Pure, no DOM, no floats
    rational.ts                #   Fraction (BigInt), parse, parseEntry (input limits)
    surd.ts                    #   Surd c·√r, isqrt, solveQuadratic, ± formatting
    matrix.ts                  #   Matrix/Vector utils, determinant (reference), primitive int vectors
    polynomial.ts              #   Polynomial over ℚ, synthetic division, rational-root factoring
    rref.ts                    #   RREF with recorded row ops, rank, nullSpace, inverse
    cofactor.ts                #   generic Laplace expansion (Ring<T>), A − λI, characteristicPolynomial
    index.ts
  latex/tex.ts                 # LaTeX string builders (matrixTex, rowOpTex, factorTex, …). Pure
  steps/                       # the shared Step model + builders. Pure (no DOM)
    types.ts                   #   Step, MatrixView, CellView, Role, Annotation, CustomBlock, ComputeResult
    build.ts                   #   matrixView, vectorView, placeholderView, op, withRoles, stepIds
    validate.ts                #   validateSteps (used by every feature's tests), findDecimal
    rowop-steps.ts             #   shared: row-reduction → steps (row-identity keys, FLIP swaps)
    cofactor-steps.ts          #   shared: cofactor expansion → steps, generic over ℚ and ℚ[λ]
  ui/                          # DOM layer
    dom.ts  icons.ts  theme.ts  katex.ts  chrome.ts  features.ts  url-state.ts
    matrix-input.ts            #   Matrix Input component (DESIGN §5)
    feature-page.ts            #   mountFeaturePage(config): the shared page shell; mountComingSoon
    step-viewer/               #   StepViewer: render.ts, animate.ts (FLIP/WAAPI), timeline.ts
  styles/                      # tokens.css (from DESIGN §4), base, matrix, step-viewer, matrix-input, feature-page, landing
  pages/landing.ts             # landing page entry
  features/
    _demo/                     # reference feature (RREF + cofactor) used by e2e; copy its shape
    multiply/  determinant/  charpoly/  jordan/  gram-schmidt/
      page.ts                  #   entry point (currently a "coming soon" stub)
tests/e2e/                     # Playwright specs: smoke, step-viewer (demo), a11y (axe)
.github/workflows/ci.yml
```

---

## 3. Module boundaries (dependency rules)

```
          core  ◄────────── latex ◄───────── steps ◄─────────── features/<id>/algorithm.ts
           ▲                                   ▲                         ▲
           │                                   │                         │
           └──────────────── ui ───────────────┘◄──── features/<id>/page.ts, renderers.ts
```

- `core`, `latex`, `steps` and `features/*/algorithm*.ts` are **pure**: no DOM, no `window`.
  ESLint enforces this, and it also bans `Math.sqrt`/`parseFloat` there (the **no-float rule**).
- `steps` never imports `ui`. The Step list is plain data that you can serialise to JSON
  (strings, numbers, booleans). Snapshot tests depend on this.
- `ui` never computes math. It renders `Step`s and collects input.
- A feature package imports from `core`, `latex`, `steps` and `ui`, and **never from another
  feature package**. Cross-feature navigation is done with URLs (`featureLink`).
- Changes to shared code (`core`, `latex`, `steps`, `ui`, `styles`) go through the Tech Lead
  as a small separate PR (`foundation/<topic>`). Feature PRs must not edit shared files
  (see §8.3 if you need something).

---

## 4. Exact-arithmetic core API (`src/core`)

All values are immutable. All formatting methods return: `toString()` (ASCII, stable, used in
URLs, keys and snapshots), `toDisplay()` (U+2212 minus, for cells), `toTex()` (KaTeX) and
`toSpeech()` (words, for aria-live).

### 4.1 `rational.ts`
```ts
class Fraction {                      // invariant: reduced, den > 0, zero = 0/1
  readonly num: bigint; readonly den: bigint;
  static of(num: bigint|number, den?: bigint|number): Fraction;
  static from(x: Fraction|bigint|number|string): Fraction;
  static parse(text: string): { ok: true; value: Fraction } | { ok: false; error: string };
  static ZERO, ONE, MINUS_ONE;
  add/sub/mul/div(x), neg(), abs(), inv(), pow(int);
  isZero(), isOne(), isInteger(), isNegative(), sign(), equals(x), compare(x), lt(x), gt(x);
  toString(), toDisplay(), toTex(style?: 'frac'|'tfrac'|'dfrac'|'slash'), toSpeech(), toJSON();
}
frac(a, b?): Fraction;  gcd(a, b); lcm(a, b); bigAbs(a);
parseEntry(text, limits = { maxDigits: 6 }): ParseResult   // user-facing messages (PRD §4)
```
`parse` accepts `3`, `-2`, `+7`, `2.5`, `.5`, `3.`, `3/4`, `-6/8`, `3/-4` and Unicode minus.
It rejects empty input, `3//4`, `1/0`, `1e3`, expressions and variables.

### 4.2 `surd.ts`
```ts
class Surd {                          // coef · √rad, rad square-free (1 = rational)
  static of(coef, rad?); static rational(q); static sqrt(q: FractionLike);   // √(p/q) = √(pq)/q
  isRational(), isZero(), square(): Fraction, mul, div, inv, neg, add (same radicand only);
  toDisplay() "2√2", "√6/6";  toTex() "\frac{\sqrt{6}}{6}";  toTexReciprocal() "\frac{1}{\sqrt{6}}";
}
isqrt(n: bigint); isPerfectSquare(n); extractSquare(n) → { outside, inside };
solveQuadratic(a, b, c): QuadraticRoots      // 'rational' | 'real' (p ± q) | 'complex' (p ± q·i)
quadraticRootsTex(r, variable?)  →  "\lambda = \frac{1 \pm \sqrt{5}}{2}",  "\lambda = \pm i"
plusMinusTex(p, q, imaginary)
```

### 4.3 `matrix.ts` (imported as `* as M` or by name)
`type Matrix = readonly (readonly Fraction[])[]`, `type Vector = readonly Fraction[]`.
`matrix(rows)`, `vector(xs)`, `rows/cols/dims/isSquare/at`, `zeros`, `identity`, `clone`, `map`,
`transpose`, `add`, `sub`, `scale`, `multiply` (throws on mismatch), `power`, `equals`,
`isZeroMatrix`, `isUpperTriangular`, `isLowerTriangular`, `isDiagonal`, `trace`, `minor(i,j)`,
`getRow`, `getColumn`, `fromColumns`, `determinant` (reference only, with no steps), `dot`, `vadd`,
`vsub`, `vscale`, `isZeroVector`, `vequals`, `matVec`, `toPrimitiveIntegerVector(v)` →
`{ vector, factor }` (JF-AC-09, GS integer rescaling), `toStrings`, `toDisplay`.

### 4.4 `polynomial.ts`
```ts
class Polynomial {                     // coeffs ascending; zero = [] (degree −1)
  static of(asc), fromDescending(desc), constant(c), monomial(c, k), linear(r) /* x − r */, ZERO, ONE, X;
  degree(), coeff(k), leading(), isZero(), equals(p);
  add, sub, neg, scale, mul, pow, eval(x), derivative(), monic(), divmod(d), syntheticDivide(r);
  static gcd(a, b); isSquareFree(); toPrimitiveInteger();
  toTex(variable = '\\lambda'), toDisplay(variable = 'λ'), toString(variable = 'x'), toSpeech();
}
positiveDivisors(n); rationalRootCandidates(p): Fraction[] | null;
factorRational(p): Factorization       // { leading, roots: {value, multiplicity}[] (ascending),
                                        //   residual (monic, no rational roots), residualQuadratic?,
                                        //   candidates, trace: {poly, root, division}[] }
factoredTex(f, variable?)              // "-(\lambda - 1)(\lambda - 2)^{2}(\lambda^{2} + 1)"
```
`trace` holds one synthetic division per root found, in order. It is the data for the CP
"one step per root" factoring steps.

### 4.5 `rref.ts`
```ts
type RowOp = { kind: 'swap'; i; j } | { kind: 'scale'; row; factor } | { kind: 'add'; target; source; factor };
rref(M, { pivotColumnLimit?, echelonOnly? }): { input, rref, steps: {op, pivot, before, after}[], pivotCols, rank, freeCols };
applyRowOp(M, op); rank(M); nullSpace(M, { integer = true }); inverse(M): Matrix | null; isIndependent(vs);
```
The pivot is always the **first** non-zero row at or below the current row (PRD §4 determinism).
Per column the order is: swap, then scale to 1, then eliminate the other rows from top to bottom.

### 4.6 `cofactor.ts`
```ts
interface Ring<T> { zero; one; add; sub; mul; neg; isZero; equals }
RationalRing: Ring<Fraction>;  PolynomialRing: Ring<Polynomial>;
chooseExpansionLine(m, isZero): { kind: 'row'|'col'; index }   // most zeros; ties: lowest index, rows first
cofactorExpand(m, ring, { line?, expand2x2? }): CofactorNode<T>   // full tree: terms, signs, skipped, minors, det
lambdaMatrix(A): Polynomial[][];  characteristicPolynomial(A): Polynomial   // det(A − λI), PRD convention
```

---

## 5. The shared Step model (`src/steps/types.ts`)

This matches DESIGN §2.1 and adds the fields the viewer needs. Every value is already
formatted, so the viewer never sees a `Fraction`.

```ts
interface Step {
  id: string;                    // unique in the list (use stepIds('det'))
  title: string;                 // ≤ 48 chars
  narration: string;             // plain words for aria-live; no TeX/symbols ("times", "minus", "lambda")
  explanation?: string;          // visible text; supports role words: "[[pivot:the pivot]]"
  explanationTex?: string;       // KaTeX display formula for this step (required by validateSteps)
  matrices: (MatrixView | StageOperator)[];  // stage, left → right (or grid areas via `layout`)
  layout?: string;               // extra stage class, e.g. "stage--falk" (multiplication textbook layout)
  annotations?: Annotation[];    // rowop pill+arrow | band (row/col bar) | chip | callout | sign-pattern
  custom?: CustomBlock[];        // feature-specific visuals → registered renderer by `kind`
  result?: { label: string; tex: string };   // "So far" box
  group?: string;                // timeline phase; consecutive equal groups merge
  why?: string;                  // "Why?" disclosure
  final?: boolean;               // final result card (✓ on result cells)
  compound?: boolean;            // allows up to 900 ms of transitions
}
interface MatrixView { key; label?; ariaName?; cells: CellView[][]; decoration?: 'brackets'|'det-bars'|'none';
                       size?: 'default'|'compact'|'wide'; area?; columnHeaders?; augmentAfter? }
interface CellView   { key; value; roles: Role[]; badge?; tag?; speech? }
type Role = 'pivot'|'result'|'current'|'changed'|'operand'|'eliminated'|'zero'|'placeholder'|'free';
type ComputeResult = { ok: true; steps: Step[] } | { ok: false; message: string; detail?: string };
```

**Key contract (mandatory).** Transitions diff step *i* and step *i+1* by `MatrixView.key` and
`CellView.key`:
- If the same cell key has a new value, the old value slides out and the new one slides in.
- If the same cell key is at a new position, the cell FLIP-moves.
- A new matrix key fades in.

Conventions:
- Default cell key: `${matrixKey}:${i}:${j}` (0-based, `cellKey()`).
- When rows are swapped, keys follow the row **content** (`rowCellKey(key, rowId, j)`).
- When a minor is extracted, the minor's cells keep the parent's keys and the parent's copies get
  a suffix `@p` (see `cofactor-steps.ts`).
- Keys must be unique within a step. `validateSteps` checks this.

Builders (`steps/build.ts`): `matrixView(key, values, { label, roles, key, badge, tag, decoration, size, area, … })`,
`vectorView`, `placeholderView`, `op(key, text, tex?)`, `withRoles(view, pick)`, `stepIds(prefix)`.
Values can be `Fraction`, `Polynomial`, `Surd` or display strings.

Shared step generators (foundation-owned, used by several packages):
- `rowReductionSteps(A, { ids, matrixKey, label, group, echelonOnly, pivotColumnLimit, augmentAfter, explainSuffix })`
  returns `{ steps, result, rowIds }`.
- `cofactorExpansionSteps(node, { ids, matrixKey, detTex, detSpeech, group, size })` works for `CofactorNode<Fraction>`
  and `CofactorNode<Polynomial>`.

---

## 6. How a feature page plugs in

Every `src/features/<id>/page.ts` does exactly this:

```ts
import '../../styles/main.css';
import './<id>.css';                         // feature-specific BEM classes, tokens only
import { mountFeaturePage } from '../../ui/feature-page';
import { <id>Steps } from './algorithm';
import { PRESETS } from './presets';
import { renderers } from './renderers';     // optional custom stage visuals

mountFeaturePage({
  id: '<id>',
  intro: 'One-line intro.',
  inputs: [{ key: 'A', options: { rows: 3, cols: 3, square: true, minRows: 1, maxRows: 5 } }],
  presets: PRESETS,                          // ≥ 3; first one loads on page open (DESIGN §1.3 empty state)
  options: [{ name: 'granularity', label: 'Steps', type: 'select', choices: [...], default: 'entry' }],
  tabs: { name: 'method', label: 'Method', default: 'row', items: [...] },   // optional
  compute: ({ matrices, options }) => <id>Steps(matrices.A!, ...),         // PURE
  customRenderers: renderers,                // { 'expansion-tree': fn, 'vec-diagram': fn, ... }
  setup: (page) => { /* extra buttons (Try B·A), CTAs via page.onComputed */ },
  onOptionChange: (name, value, page) => { /* dependent UI: inputs.A.setLimits, page.setOptionChoices (§11) */ },
});
```

The shell (`ui/feature-page.ts`) provides:
- chrome (header, nav, theme toggle, footer, `?` shortcuts dialog), page head and method tabs;
- Matrix Inputs with validation, presets and options;
- Visualize, plus the "matrix changed" stale overlay, the assertive error summary and focus handling;
- URL state: inputs and options go in the **query** (`?A=1,2;3,4&method=row`) and the step goes in
  the **hash** (`#step=4`), so a reload restores the feature, input and step (UX-AC-09);
- the **StepViewer** with controls, timeline, keyboard, autoplay, narration and transitions.

The StepViewer API (`ui/step-viewer`) is
`new StepViewer(root, { customRenderers, keyboard, onStepChange })`, with `setSteps(steps, i)`,
`goTo(i)`, `next/prev/first/last`, `nextGroup/prevGroup`, `play/pause/togglePlay`, `setSpeed`,
`showMessage` and `focusTitle`.

A custom renderer has the signature
`(container, data, { step, index, mode, reducedMotion, speed }) => void | cleanup`. It must
respect `reducedMotion` and may use floats **only for drawing coordinates**. Every number
printed as text must come from exact values.

`src/features/_demo/` is a complete working example (RREF tab and cofactor tab) and is the
template to copy.

---

## 7. Testing strategy

### 7.1 Unit tests (Vitest, colocated `*.test.ts`)
- **Core**: property-style and reference tests exist for every function (148+ tests). Coverage
  target ≥ 95 % lines for `core`, `latex` and `steps`.
- **Every feature algorithm must test:**
  1. all PRD §7 reference cases for its feature: final result **and** intermediate values the ACs name;
  2. `expect(validateSteps(steps)).toEqual([])` for **every preset and reference case**. This covers
     non-empty title, narration and TeX, unique keys, and no decimals (UX-AC-05, UX-AC-10);
  3. step-count and ordering ACs (for example MUL-AC-04/06);
  4. performance: the largest input builds all steps in < 300 ms (UX-AC-11);
  5. determinism: the same input gives the same `JSON.stringify(steps)` (snapshot tests allowed, PRD §4).
- UI units run in jsdom (`// @vitest-environment jsdom`): matrix input, viewer and URL state are already covered.

### 7.2 System tests (Playwright, `tests/e2e/`)
- The `webServer` runs `LA_DEMO=1 npm run build && npm run preview` on port 4173. There are two
  projects: Desktop Chrome, and a 360 × 740 viewport.
- Existing specs:
  - `smoke.spec.ts`: landing, nav, theme persistence, no foreign requests, no console errors,
    and all pages load.
  - `step-viewer.spec.ts`: controls, keyboard, typing isolation, hash and query restore,
    validation, reduced motion, slider, tabs, 360 px.
  - `a11y.spec.ts`: axe, zero serious or critical violations, every page, light and dark.
- **Each feature adds `tests/e2e/<id>.spec.ts`:**
  - every preset loads and computes without console errors (UX-AC-04);
  - feature-specific visuals (for example the highlighted row and column, the "Try B·A" button,
    and the Jordan → charpoly hand-off);
  - URL round-trip;
  - no page-level horizontal scroll at 360 px with the largest input.
- QA owns the full test plan. These are the minimum gates for merging.

### 7.3 Definition of done (per work package)
`npm run lint && npm run typecheck && npm test && npm run build && npm run test:e2e` pass; all
listed ACs have a test that names the AC ID in its title; there are no `console.log` calls; the
feature uses tokens only (no raw hex); and light, dark and reduced-motion have been checked manually.

---

## 8. Git workflow

### 8.1 Branches and PRs
- `main` is protected and always green. The only way in is a PR with passing CI and Tech Lead approval.
- There is **one branch per feature**, `feature/<name>`, and **one PR per feature**. The Tech Lead
  reviews and **squash-merges** into `main`. Before merging, rebase the branch on `main`.
- Foundation changes go on `foundation/<topic>` branches, as small PRs reviewed the same way.
- Docs: `docs/<topic>` (PR #1 = `docs/product-and-design`).
- Commit messages are imperative and scoped, for example `determinant: add cofactor expansion steps`.

### 8.2 Parallel development with worktrees
```bash
git worktree add ../la-multiply      -b feature/matrix-multiplication    main
git worktree add ../la-determinant   -b feature/determinant              main
git worktree add ../la-charpoly      -b feature/characteristic-polynomial main
git worktree add ../la-jordan        -b feature/jordan-diagonalization   main
git worktree add ../la-gram-schmidt  -b feature/gram-schmidt             main
# in each worktree: npm ci && npx playwright install chromium
```
Each package touches only its own files (§9), so the five PRs merge without conflicts.

### 8.3 When a package needs something shared
Do not edit `src/core|latex|steps|ui|styles` inside a feature branch. Do this instead:
- open an issue or tell the Tech Lead;
- meanwhile, put a local helper in `src/features/<id>/` and mark it `// TODO(foundation): promote`;
- the Tech Lead moves it to a shared module in a `foundation/*` PR.

### 8.4 CI (`.github/workflows/ci.yml`)
On every PR and on pushes to `main`:
- **checks** job: `npm ci` → `lint` → `typecheck` → `test:coverage` → `build`, then upload `dist`;
- **e2e** job: Playwright Chromium (with deps) → `test:e2e`, and upload the report if it fails.

---

## 9. Work packages

Each package is independent: it depends only on the foundation (this branch), never on
another package. Every package uses the same file set:

```
src/features/<id>/algorithm.ts        # pure: inputs → ComputeResult (and analysis helpers)
src/features/<id>/algorithm.test.ts   # reference cases, validateSteps, ACs, perf
src/features/<id>/presets.ts          # ≥ 3 presets (DESIGN §5.5 names + PRD edge cases)
src/features/<id>/page.ts             # replace the stub with mountFeaturePage({...})
src/features/<id>/<id>.css            # feature-only styles (BEM from DESIGN §8; tokens only)
src/features/<id>/renderers.ts        # optional custom renderers (DOM allowed)
tests/e2e/<id>.spec.ts                # system tests
```

Every package must also satisfy the common ACs: UX-AC-01 to 07, UX-AC-09 to 12, and UX-AC-08 (the
existing a11y spec already scans every page).

### WP-1 Matrix multiplication: `feature/matrix-multiplication` (`multiply`)
```ts
export type MulGranularity = 'entry' | 'row';
export interface MultiplyOptions { granularity: MulGranularity; showProducts: boolean }
export type DimensionCheck =
  | { ok: true; m: number; n: number; p: number }
  | { ok: false; aCols: number; bRows: number; reverseDefined: boolean };   // reverseDefined ⇔ p = m
export function checkDimensions(a: Matrix, b: Matrix): DimensionCheck;
export function multiplySteps(a: Matrix, b: Matrix, options: MultiplyOptions): ComputeResult;
export const PRESETS: Preset[];
```
- **ACs:** MUL-AC-01 … MUL-AC-08.
- **Inputs:** two independent `MatrixInput`s (A, B), each 1–5 × 1–5. Do **not** link the inner
  sizes (see §10, D-6).
- **Mismatch:** return `ok: true` with a single dimension-check step that carries an error callout
  and highlights both numbers. In `setup`, use `page.onComputed` and `checkDimensions` to show
  **"Try B·A"** only when p = m. The button swaps the inputs and visualizes.
- **Steps:**
  - dimension check;
  - in per-entry mode, m·p entry steps in row-major order; with `showProducts` (default on for
    sizes up to 3×3), each product is shown as its own detail step;
  - in per-row mode, m row steps;
  - a final step.
- **Visuals:**
  - textbook ("falk") layout: `layout: 'stage--falk'`, with `area` a/b/c set on the views;
  - row and column bands;
  - operand badges on the matched pairs;
  - placeholders in C until each value is written.
- **Deps:** foundation only.

### WP-2 Determinant: `feature/determinant` (`determinant`)
```ts
export type DetMethod = 'row' | 'cofactor';
export interface DeterminantOptions { method: DetMethod; line: 'auto' | ExpansionLine }
export interface EliminationTrace {
  ops: { op: RowOp; pivot: { row: number; col: number }; before: Fraction[][]; after: Fraction[][] }[];
  upper: Fraction[][]; swaps: number; det: Fraction; singularColumn: number | null;
}
export function eliminate(a: Matrix): EliminationTrace;        // swaps + eliminations only, no scaling; stops at a missing pivot
export function determinantSteps(a: Matrix, options: DeterminantOptions): ComputeResult;
export function parseLineOption(value: string): 'auto' | ExpansionLine;   // "auto" | "r1".."r5" | "c1".."c5"
export const PRESETS: Preset[];
```
- **ACs:** DET-AC-01 … DET-AC-10.
- **Method tabs:** Row reduction (default) | Cofactor expansion. Cofactor is limited to 4×4: call
  `inputs.A.setLimits` and show the explanatory note (DET-AC-07). For n = 2, either method shows
  the ad − bc step (DET-AC-10). For n = 1, there is a single step.
- **Row reduction:**
  - write your own `eliminate`, because the PRD stops at a missing pivot, which `rref` does not;
  - reuse the visual conventions of `rowReductionSteps`: `rowCellKey`, the rowop annotation, and
    `rowOpTex`;
  - track the factor with `chip` annotations `×(−1)` (`.det-factors`);
  - finish with the triangular product and an invertible/singular verdict.
- **Cofactor:** use `cofactorExpand` + `cofactorExpansionSteps`.
- **Optional:** add the **expansion-tree** renderer (DESIGN §3.2) in `renderers.ts` as a
  `CustomBlock` of kind `expansion-tree`. The Tech Lead may later promote it to `ui/` for CP.
- Sarrus is optional (PRD); skip it in v1.
- **Deps:** foundation only.

### WP-3 Characteristic polynomial: `feature/characteristic-polynomial` (`charpoly`)
```ts
export interface CharPolyAnalysis {
  poly: Polynomial;                // det(A − λI)
  monic: Polynomial;               // det(λI − A) = (−1)^n p(λ)
  factorization: Factorization;    // core factorRational
  eigenvalues: { value: Fraction; multiplicity: number }[];
  trace: Fraction; det: Fraction;
  triangular: boolean;
}
export function analyzeCharPoly(a: Matrix): CharPolyAnalysis;
export function charPolySteps(a: Matrix): ComputeResult;
export function termTable(terms: Polynomial[]): { degree: number; coeffs: Fraction[]; sum: Fraction }[];  // poly-table data
export const PRESETS: Preset[];
```
- **ACs:** CP-AC-01 … CP-AC-08.
- **Steps:**
  - λ-insertion: A → A − λI, which only touches the diagonal; use `lambdaMatrix` with
    `size: 'wide'`;
  - determinant bars;
  - expansion via `cofactorExpand(lambdaMatrix(A), PolynomialRing)` + `cofactorExpansionSteps`
    (`detTex: '\\det(A - \\lambda I)'`);
  - multiply out and collect terms (`poly-table` custom renderer; colour by degree with
    `\htmlClass{tex-poly-k}`);
  - sanity checks (trace and determinant), shown as chips;
  - factoring, with one step per synthetic division from `factorization.trace`;
  - the quadratic residual via `quadraticRootsTex`, or the degree ≥ 3 note;
  - the result, with both conventions (CP-AC-07).
- **CTA:** for n ≤ 4, add "Continue to diagonalization →" with
  `featureLink('jordan.html', { A: encodeMatrix(...) })` (CP-AC-08).
- **Optional renderers:**
  - `factor-tree`;
  - `poly-plot`, an SVG plot. It may use floats for coordinates only; axis labels must be
    exact integers.
- **Deps:** foundation only. It does **not** import the determinant package.

### WP-4 Diagonalization / Jordan form: `feature/jordan-diagonalization` (`jordan`)
```ts
export interface EigenInfo {
  value: Fraction; algebraic: number; geometric: number;
  eigenvectors: Fraction[][];            // primitive integer vectors (JF-AC-09)
  rankSequence: number[];                // r_k = rank((A − λI)^k), k = 1.. until stable (JF-AC-06)
  blockSizes: number[];                  // descending
}
export interface JordanBlock { eigenvalue: Fraction; size: number }
export type JordanResult =
  | { kind: 'ok'; diagonalizable: boolean; eigen: EigenInfo[]; blocks: JordanBlock[];
      chains: Fraction[][][]; P: Fraction[][]; J: Fraction[][]; Pinv: Fraction[][] }
  | { kind: 'non-rational'; poly: Polynomial; factorization: Factorization; distinct: boolean };
export function jordanDecomposition(a: Matrix): JordanResult;
export function jordanMatrix(blocks: JordanBlock[]): Fraction[][];   // 1s on the superdiagonal
export function jordanSteps(a: Matrix): ComputeResult;
export function randomJordanFriendly(n: number): string[][];         // A = P J P⁻¹ with unimodular P (DESIGN §5.5)
export const PRESETS: Preset[];
```
- **ACs:** JF-AC-01 … JF-AC-10. The size is limited to 1–4 (JF-AC-08) with the tooltip text.
- **Math:**
  - use `characteristicPolynomial` and `factorRational` from core. If `residual.degree() > 0`,
    the result is `non-rational`; use `isSquareFree` for the "diagonalizable over ℂ" note (JF-AC-07);
  - eigenspaces: `rowReductionSteps(A − λI)` gives the RREF sub-steps, `freeCols` gives the
    free-variable `free` role, and `nullSpace` gives the basis.
- **Chains (PRD top-down rule):**
  - for s from the largest block size down to 1, start (#blocks ≥ s) − (#blocks ≥ s+1) new chains;
  - each new chain takes the first basis vector of ker Nˢ (in `nullSpace` order) that increases
    rank(basis of ker Nˢ⁻¹ ∪ the vectors already placed at level s);
  - then the chain is vᵢ₋₁ = N vᵢ;
  - this is deterministic.
- **Order:**
  - eigenvalues ascending;
  - blocks by size, descending;
  - P columns go v₁…v_s per chain.
- **Verification:** AP = PJ entry by entry (✓, JF-AC-10). P⁻¹ comes from `inverse` and is shown
  as a result only (PRD §8).
- **Visuals:**
  - assembly FLIP: chain-vector cell keys reused as P's column cell keys;
  - `.jordan-block` outlines;
  - an optional `eigen-plane` renderer for n = 2.
- **Deps:** foundation only. It links to the charpoly page by URL, not by import.

### WP-5 Orthonormal basis (Gram–Schmidt): `feature/gram-schmidt` (`gram-schmidt`)
```ts
export interface GSProjection { onto: number; dotVU: Fraction; dotUU: Fraction; coef: Fraction; vector: Fraction[] }
export interface GSStepData { index: number; v: Fraction[]; projections: GSProjection[]; u: Fraction[]; dependent: boolean; zeroInput: boolean }
export interface GSBasisVector { u: Fraction[]; uInt: Fraction[]; normSq: Fraction; norm: Surd; scale: Surd /* 1/‖uInt‖ */ }
export interface GSResult { vectors: Fraction[][]; trace: GSStepData[]; basis: GSBasisVector[]; discarded: number[]; rank: number }
export function vectorsFromMatrix(m: Matrix, asRows: boolean): Fraction[][];   // GS-AC-09
export function gramSchmidt(vectors: Fraction[][]): GSResult;                  // classical, unnormalized u's
export function gramMatrix(basis: GSBasisVector[]): Surd[][];                  // QᵀQ, exact (GS-AC-07)
export function gramSchmidtSteps(vectors: Fraction[][]): ComputeResult;
export const PRESETS: Preset[];
```
- **ACs:** GS-AC-01 … GS-AC-09.
- **Input:** one `MatrixInput` with `rowsLabel: 'Dimension n'` and `colsLabel: 'Number of vectors k'`,
  1–5 × 1–5. k > n is allowed and gets an info note. Add a "vectors as rows" checkbox option.
- **Unit vectors:** e = `scale` · `uInt`, displayed as (1/√6)·(1, 2, −1) or √6/6·(…) via
  `Surd.toTexReciprocal`/`toTex`. Never decimals (§10, D-4).
- **Visuals:**
  - the `vec-diagram` renderer for n ∈ {2, 3} (SVG, 3D orthographic, drag or arrow-key rotate,
    floats for drawing only);
  - the column-panel view for n ≥ 4 (GS-AC-08);
  - a dot-product table.
- **Deps:** foundation only.

### Dependency summary

| Package | Depends on (foundation) | Depends on other packages |
|---|---|---|
| WP-1 multiply | `core/matrix`, `steps/build`, `latex.productSumTex` | none |
| WP-2 determinant | `core/cofactor`, `core/rref` (`RowOp`, `applyRowOp`), `steps/cofactor-steps`, `steps/rowop-steps` (conventions) | none |
| WP-3 charpoly | `core/cofactor` (`lambdaMatrix`, `PolynomialRing`), `core/polynomial` (`factorRational`), `core/surd`, `steps/cofactor-steps` | none (shares the visuals with WP-2 through the foundation) |
| WP-4 jordan | `core/cofactor.characteristicPolynomial`, `core/polynomial`, `core/rref` (`nullSpace`, `rank`, `inverse`), `core/matrix.power`, `steps/rowop-steps` | none (URL link to the charpoly page) |
| WP-5 gram-schmidt | `core/matrix`, `core/surd`, `core/rref.rank` | none |

The suggested merge order is WP-1 → WP-2 → WP-3 → WP-4 → WP-5, which runs from simple to
advanced and matches the nav. Every order works, because the packages do not touch the same files.

---

## 10. Decisions on PRD / DESIGN conflicts (Tech Lead)

| # | Topic | PRD | DESIGN | Decision |
|---|---|---|---|---|
| D-1 | Size limits | det, charpoly, GS up to 5×5 (k ≤ 5, k > n allowed), Jordan ≤ 4, min 1×1 | charpoly ≤ 4; GS n, k ≤ 4 with k ≤ n; det min 2 | **PRD.** The cell size is `wide` for polynomial entries, and the stage scrolls internally. |
| D-2 | Entry limits | ≤ 6 digits for numerator and denominator | \|value\| ≤ 999, ≤ 4 decimals | **PRD** (`DEFAULT_ENTRY_LIMITS.maxDigits = 6`), applied to the reduced value. |
| D-3 | URL state | hash (UX-11) | query (§5.6) | **Both.** Inputs and options go in the query and the step goes in `#step=N`. |
| D-4 | GS decimals | none anywhere (UX-AC-10) | muted decimal approximations under radicals (§3.5) | **PRD:** no decimals. Projections use the unnormalized u's (PRD F5), not e's. |
| D-5 | Jordan chains | top-down: v_s ∈ ker Nˢ \ ker Nˢ⁻¹, then v_{k−1} = N v_k | bottom-up: solve (A − λI)v₂ = v₁ | **PRD.** Bottom-up can fail when v₁ ∉ im N. |
| D-6 | Multiply size controls | independent, with mismatch handling (MUL-AC-03) | inner size linked | **PRD:** independent controls, otherwise the mismatch case cannot be reached. |
| D-7 | Multiply granularity | per entry / per row | per entry + "Show each product" detail | **Both:** `granularity` select and `showProducts` checkbox. |
| D-8 | Determinant default tab | row reduction default | tab order Cofactor \| Row | Row reduction is listed first and is the default. |
| D-9 | Speed options | 0.5×/1×/2× | 0.5×/1×/1.5×/2× | DESIGN (it is a superset). |
| D-10 | Accessibility target | WCAG 2.1 AA | WCAG 2.2 AA | Target 2.2 AA. Automated axe runs the wcag2a/2aa/21a/21aa/**22aa** rule sets. |
| D-11 | CP → Jordan CTA | shown when n ≤ 4 | shown when the roots are rational | **PRD.** The Jordan page explains when the eigenvalues are not rational. |
| D-12 | Inter font family name | n/a | `"Inter"` | Prepended `"Inter Variable"` (the name the bundled variable font registers). This is the only token change. |
| D-13 | Dark tokens without JS | n/a | the media-query block is left empty with a "same as below" note | The full dark block is duplicated inside `@media (prefers-color-scheme: dark)`. An inline `<head>` script also sets `data-theme` before first paint (no flash). |
| D-14 | Controls overflow on xs | First/Last + speed + motion go into a "⋯" menu below 480 px | n/a | v1 wraps the extra controls onto a second row of the docked bar instead. It is simpler and fully keyboard and touch accessible. |

---

## 11. Foundation changelog

### v1.1: follow-ups from the developer reports

All changes are backward compatible. Feature branches based on `0842e5d` rebase cleanly
unless they edited shared files.

**Feature page shell (`ui/feature-page.ts`)**
- **Computed option defaults.** `OptionSpec.default` can be a function of the input sizes,
  `(sizes: InputSizes) => string`.
  - While the option is *automatic*, the shell re-evaluates it whenever any input changes size.
    That covers the steppers, Random, paste, presets and URL loading.
  - The option stops being automatic once it is set explicitly: by the user's control,
    `page.setOption`, a preset that names it, or the URL.
  - Loading a preset that does not name the option makes it automatic again.
  - Example (multiplication): "Show each product" uses
    `default: (s) => String(s.A.rows <= 3 && s.A.cols <= 3 && s.B.rows <= 3 && s.B.cols <= 3)`.
- **`config.onOptionChange(name, value, page)`.** Called after an option or tab value actually
  changes, from any source. It is also called once at mount with every initial value.
  - Use it for dependent UI. For example, the determinant cofactor tab can call
    `page.inputs.A.setLimits({ maxRows: 4, limitNote: '…' })`.
  - Do not wrap `page.setOption` for this.
  - Re-setting an unchanged value does not trigger it again.
- **`page.setOptionChoices(name, choices)`.** Replaces a select's choices at runtime, for
  example expansion lines R1…Rn, C1…Cn when the size changes. It keeps the current value if
  it is still valid; otherwise it picks the first choice.
- **`page.sizes()`.** Returns the current input sizes.

**Matrix Input (`ui/matrix-input.ts`)**
- `setValues` now fires `onResize` when the size changes. Presets and the URL go through it.
- New option `limitNote`. While the input is at its maximum size, the note is shown as text
  under the steppers and as the tooltip on the + button. Example: "Jordan form supports up to
  4×4." `setLimits` also accepts `limitNote`.

**Steps**
- `cofactorExpansionSteps` has two new options:
  - `lineChoice: 'auto' | 'user'`, default `'auto'`. With `'user'`, the narration says "the one
    you chose" instead of "has the most zeros".
  - `lineReason`, which replaces that sentence with your own text.
  - Both affect only the root line; minors are always chosen automatically.
- `MatrixView.regions` (and the `matrixView` option `regions`) draws outlined rectangles, with
  inclusive `rows`/`cols`, a `tone` and an optional `label`. Use them for Jordan blocks, minors
  and the parts of augmented matrices.

**Styles**
- `.stage--falk` stacks as `A · B = C` vertically below 768 px. The grid areas are
  `a`, `op`, `b`, `eq`, `c`.
- A matrix with a column band gets extra space under its label, so the band no longer overlaps
  the label.
- New KaTeX tone classes: `\htmlClass{tex-error}{…}`, `tex-success` and `tex-warning`.

**Core**
- `factorRational` no longer gives up when the rational-root candidate list is too large or
  an integer is too hard to factor. It falls back to `rationalRootsByIsolation`, which is exact:
  1. isolate each real root with a Sturm sequence;
  2. shrink its interval below 1/D²;
  3. test the simplest fraction inside the interval.

  In that case `Factorization.candidates` is `null`; the UI should say "too many candidates to
  list". Trial division is now capped at 10⁵.
- There is also a new helper, `simplestBetween(l, h)`.

**Tooling**
- `playwright.config.ts`:
  - set the port with `PW_PORT` (default 4173), for example
    `PW_PORT=4175 npm run test:e2e` in a worktree;
  - an already-running server is reused **only** with `PW_REUSE_SERVER=1`, so parallel
    worktrees never test each other's builds.
- Vitest also collects `tests/**/*.test.ts`.
- ESLint ignores `.claude/` and pins `tsconfigRootDir`, so nested git worktrees no longer
  break `npm run lint` in the main checkout.
- `.claude/worktrees/` is git-ignored.
- The smoke test accepts `?query`/`#step` on feature URLs.
- axe also runs `wcag22aa`.

### v1.2: second round of developer and QA reports

**Step Viewer and feature page shell**
- **Scrollable regions are keyboard-accessible.** This fixes the axe rule
  scrollable-region-focusable, which was rated serious at 360 px.
  - `.stage`, `.explain-panel__math` and `.explain-panel__sofar` are now `role="region"` with
    an `aria-label`.
  - Whenever one of them overflows, it gets `tabindex="0"` and the `.is-scrollable` class. The
    check reruns after every render and on window resize.
  - While such a region has focus, plain ←/→/Home/End scroll it natively. Shift+←/→ still
    moves between groups.
  - Feature stop-gaps for this problem (charpoly TODO) can be removed.
- **Visualize is disabled while any cell is invalid** (PRD UX-AC-03).
  - It uses `aria-disabled="true"`, so the button stays focusable.
  - Activating it anyway moves focus to the first invalid cell and announces the count
    (DESIGN §5.4).
  - In Playwright, an `aria-disabled` button counts as not enabled. Tests that click it with
    invalid input must use `click({ force: true })`.

**Matrix Input**
- `setLabels({ rows?, cols? })` renames the size steppers at runtime, including their aria
  labels. Example: Gram–Schmidt's rows/columns toggle.
- `isValid()` checks every cell without changing the UI.

**Steps**
- `cofactorExpansionSteps`:
  - the "Add the terms" step now highlights the expansion line, using the `result` role and a
    band (DET-D-01 / DET-AC-09);
  - new option `cell: { display(x), speech?(x) }` sets custom cell text. Example, constant-first
    entries for A − λI:
    `cell: { display: (p) => p.toDisplay('λ', { ascending: true }), speech: (p) => p.toSpeech('lambda', { ascending: true }) }`.

**Core**
- `Polynomial.toDisplay`, `toTex` and `toSpeech` accept `{ ascending: true }` for constant-first
  output ("2 − λ").
- `extractSquare`:
  - checks for a perfect square up front, re-checks every 1024 trial divisors, and trial-divides
    only up to 5·10⁴. A 70-digit radicand now takes a few milliseconds instead of 170–600 ms;
  - results are always exact. They are fully simplified unless a repeated prime factor is
    larger than 5·10⁴, which this app's inputs never produce.

**Tokens**
- `--vec-5` (light #9D174D, dark #F48FB1) and `--poly-5` (same values), plus `.tex-poly-5`.
  These are Tech Lead additions for 5 vectors and λ⁵. UI/UX should confirm or adjust the hue.
