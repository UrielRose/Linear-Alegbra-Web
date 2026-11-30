# Linear Algebra Visualized: Design Spec

Owner: UI/UX. Audience: developers implementing the site. This spec is prescriptive: values here are the values to ship unless the Tech Lead records a deviation in this file.

Guiding principles:

1. **One step = one idea.** Every step changes one visible thing and says one sentence about it.
2. **The matrix is the stage.** Numbers stay in place; highlights, overlays and transitions explain what happens to them.
3. **Exact arithmetic on screen.** Show fractions (`3/4`), never `0.7500000001`. Decimals entered by the user are shown as entered, results as reduced fractions when rational.
4. **Color is a second signal, never the only one.** Every role has a shape/pattern/label as well.
5. **Motion explains, then gets out of the way.** 400–600 ms transitions, zero motion under `prefers-reduced-motion`.

---

## 1. Information architecture

```
/                         Landing (hero + 5 feature cards)
/multiply.html            Matrix multiplication
/determinant.html         Determinant (tabs: Cofactor expansion | Row reduction)
/charpoly.html            Characteristic polynomial
/jordan.html              Diagonalization / Jordan form
/gram-schmidt.html        Orthonormal basis (Gram–Schmidt)
```

Recommended order on the landing page and in the nav (simple → advanced): Multiplication, Determinant, Characteristic polynomial, Jordan / Diagonalization, Gram–Schmidt. Each feature page links "Next topic" to the following one; charpoly links to Jordan with "Use this matrix" (carry the matrix via URL query, see 5.6).

### 1.1 Global chrome

- **Header** (`.site-header`, height 56px, sticky, `--color-surface` with bottom `--color-border`): wordmark "Linear Algebra Visualized" (links `/`), nav with the 5 topics (`.site-nav`, current page has `aria-current="page"` + 2px accent underline), theme toggle button (sun/moon icon, `aria-label="Switch to dark theme"` / `"... light theme"`; cycles light → dark, stored in `localStorage['la-theme']`, default = system preference; set `data-theme` on `<html>`).
- Below 768px the nav collapses into a "Topics" disclosure button (`aria-expanded`) opening a full-width list.
- **Footer**: one line, muted: keyboard shortcut hint ("Press ? for shortcuts") and a link to the source.

### 1.2 Landing page

- **Hero** (`.hero`): H1 "See linear algebra happen, one step at a time." Subline (muted, max 60ch): "Enter a matrix, press play, and watch each operation unfold with a short explanation." A small looping animated 2×2·2×2 multiplication preview at right on ≥1024px (disabled under reduced motion; show the final static frame instead).
- **Feature grid** (`.feature-grid`): 5 cards, `grid-template-columns: repeat(auto-fill, minmax(280px, 1fr))`, gap `--space-6`.
- **Feature card** (`.feature-card`, whole card is a single `<a>`):
  - Top: 160px illustration area (`.feature-card__art`), inline SVG, uses role colors (e.g. multiplication shows a highlighted row and column meeting at a green result cell). SVGs are static; on hover/focus the art does one subtle 300ms transform (e.g. highlight moves one cell). No motion under reduced motion.
  - Title (`--text-lg`, 600), one-sentence description (muted, `--text-sm`), and a "level" chip (`.chip`): Basics / Core / Advanced.
  - Hover: `translateY(-2px)` + `--shadow-md`. Focus-visible: focus ring (section 7.1). Radius `--radius-lg`.

Card copy:

| Card | Title | Description | Chip |
|---|---|---|---|
| 1 | Matrix multiplication | Watch each entry form as a row meets a column. | Basics |
| 2 | Determinant | Expand by cofactors or reduce to triangular form. | Basics |
| 3 | Characteristic polynomial | Build det(A − λI) and collect the polynomial term by term. | Core |
| 4 | Diagonalization & Jordan form | Eigenvalues → eigenvectors → P, J, P⁻¹, verified. | Advanced |
| 5 | Orthonormal basis | Gram–Schmidt with a live 2D/3D vector picture. | Core |

### 1.3 Feature page layout

All five pages share one shell (`.feature-page`):

```
┌──────────────────────────────────────────────────────────────────────┐
│ header                                                               │
├──────────────────────────────────────────────────────────────────────┤
│ Page title + 1-line intro + method tabs (if any)          .page-head │
├───────────────────────┬──────────────────────────────────────────────┤
│ INPUT PANEL           │ STEP VIEWER (stage)                          │
│ .input-panel          │ .step-viewer                                 │
│  matrix input(s)      │   step title ("Step 4 of 12 · Row 2 × Col 1")│
│  options              │   stage: matrices / diagrams / tree          │
│  [Visualize] button   │   controls bar                               │
│                       │   timeline / scrubber                        │
│                       ├──────────────────────────────────────────────┤
│                       │ EXPLANATION PANEL  .explain-panel            │
│                       │   sentence + KaTeX formula for this step     │
│                       │   running result / "so far" box              │
└───────────────────────┴──────────────────────────────────────────────┘
```

- Desktop (≥1200px): grid `grid-template-columns: 320px minmax(0, 1fr)`, gap `--space-6`, max content width 1360px, page padding `--space-8`. Input panel is `position: sticky; top: 72px`.
- Tablet (768–1199px): input panel collapses to a full-width row above the viewer (matrix inputs left, options right). After "Visualize", the input panel collapses into a summary bar (`.input-summary`: tiny matrix preview + "Edit" button) to give the stage the room.
- Mobile (<768px): single column: summary bar → stage → controls (sticky to the bottom of the viewport, `.step-controls--docked`) → explanation → timeline.
- Empty state (before first Visualize): the stage shows the preset matrix already visualized at step 0 (never an empty stage). Pages load with a sensible preset and step 0 visible.

---

## 2. Step viewer (shared pattern)

### 2.1 Data contract (for devs)

Each algorithm produces an array of `Step` objects; the viewer is a pure renderer of `steps[i]`. Design-relevant fields:

```
Step {
  id: string
  title: string                 // short, ≤ 48 chars: "Row 2 × Column 1"
  narration: string             // plain text, read by aria-live (no LaTeX)
  explanationTex?: string       // KaTeX source for the explanation panel
  matrices: MatrixView[]        // what is on stage, left to right
  annotations?: Annotation[]    // arrows, op labels ("R₂ ← R₂ − 3R₁"), brackets
  result?: { label, tex }       // "so far" box content
  group?: string                // phase name for the timeline: "Eigenvalues", "P", ...
}
MatrixView {
  key: string                   // stable identity across steps (drives morphing)
  label?: string                // "A", "A − λI", "P⁻¹"
  cells: CellView[][]
}
CellView {
  key: string                   // stable identity, e.g. "A:1:2"
  value: string                 // display text ("3/4", "2 − λ")
  roles: Role[]                 // see 2.2
}
```

**Stable keys are mandatory**: transitions are computed by diffing step i and step i+1 by `MatrixView.key` and `CellView.key`.

### 2.2 Cell roles

A cell may carry several roles; precedence when styling fill: `pivot` > `result` > `current` > `changed` > `operand` > `eliminated`. The non-color marks stack.

| Role (class) | Meaning | Fill | Border / mark | Text | Non-color signal |
|---|---|---|---|---|---|
| `.cell--pivot` | Pivot / expansion entry / λ on diagonal | `--role-pivot-fill` | 2px solid `--role-pivot-line`, plus 2px inner ring (double ring) | `--role-pivot-ink`, weight 700 | Double ring + small ◆ glyph top-left (8px, `aria-hidden`) |
| `.cell--current` | Current row/column being used | `--role-current-fill` | none on cells; row/col gets a bracket bar (`.band--row` / `.band--col`, 3px `--role-current-line`) outside the matrix | `--text` | Bracket bar beside the row / above the column |
| `.cell--operand` | Specific entries in the current computation (e.g. aᵢₖ and bₖⱼ pair) | `--role-current-fill` | 2px dashed `--role-current-line` | `--role-current-ink`, 600 | Dashed outline; paired operands get matching superscript index badge (1, 2, 3…) |
| `.cell--result` | Cell being written / final answer | `--role-result-fill` | 2px solid `--role-result-line`; 3px bottom bar | `--role-result-ink`, 700 | Bottom bar + ✓ glyph when final |
| `.cell--changed` | Value changed this step (row op result) | `--role-changed-fill` | 2px solid `--role-changed-line` | `--role-changed-ink` | Dot glyph top-right; one-shot pulse (motion only) |
| `.cell--eliminated` | Zeroed / struck-out row/col for a minor / no longer relevant | `--role-elim-fill` with 45° hatch (`repeating-linear-gradient`, 1px `--role-elim-line` every 6px) | none | `--role-elim-ink`, `text-decoration: line-through` for struck rows/cols (not for computed zeros) | Hatch pattern + strike-through |
| `.cell--zero` | A computed zero below a pivot | default | none | `--text-muted` | Rendered as `0` in muted ink, no hatch |
| `.cell--placeholder` | Not yet computed result cell | `--color-sunken` | 1px dashed `--color-border-strong` | `--text-faint`, shows `?` | Dashed outline + `?` |

The ◆, ✓ and dot glyphs are CSS pseudo-elements; screen readers get roles through the narration and an `aria-label` on the cell (section 7.3).

A legend (`.role-legend`) sits below the stage, collapsible on mobile ("Legend"), and only lists roles that appear on the current page.

### 2.3 Matrix rendering

- Matrices are CSS grids (`.matrix`, `display: inline-grid; grid-template-columns: repeat(n, var(--cell-size))`), NOT KaTeX, so cells can be targeted and animated. KaTeX is used for labels, explanations, and polynomial expressions.
- Brackets: `.matrix::before/::after`, 2px `--text` left/right borders with 6px horizontal serifs top and bottom (square brackets). Determinant bars (`.matrix--det`) use plain vertical 2px bars without serifs.
- Cell size: `--cell-size: 3rem` (48px) default; `.matrix--compact` 2.25rem for ≥5×5 or for minors in the expansion tree; cells that contain polynomial entries (`2 − λ`) use `--cell-size-wide: 4.5rem`.
- Cell typography: `--font-math-num` (tabular numerals), `--text-md`, centered. Fractions displayed inline as `3/4` in cells; in the explanation panel as KaTeX `\tfrac{3}{4}`.
- Label above each matrix (`.matrix__label`, KaTeX, `--text-sm`, muted), e.g. `A`, `B`, `AB`, `A - \lambda I`.
- Operators between matrices (`·`, `=`, `→`, `~`) are `.stage__op` elements, `--text-xl`, muted.
- Row operations annotate to the right of the affected row: `.rowop-label` pill (`--radius-pill`, `--role-changed-fill`, KaTeX `R_2 \leftarrow R_2 - 3R_1`), with a curved SVG arrow from source row to target row (stroke `--role-changed-line`, 2px, arrowhead).
- Overflow: if stage content exceeds width, the stage scrolls horizontally inside `.stage` (`overflow-x: auto`) with a fade edge mask; the page never scrolls horizontally.

### 2.4 Transitions between steps

Implement with FLIP (measure before/after rects by key, then animate transform) using the Web Animations API. All durations come from motion tokens.

| Change between step i and i+1 | Animation | Duration / easing |
|---|---|---|
| Role added/removed on a cell | Background/border color crossfade | `--dur-fast` (200ms), `--ease-standard` |
| Cell value changes (same key) | Old value slides up + fades out (−8px), new value slides in from +8px | `--dur-base` (480ms), `--ease-emphasized` |
| Cell moves (same key, new position, e.g. into a minor or into P) | FLIP translate + scale from old rect to new rect | `--dur-slow` (560ms), `--ease-emphasized` |
| Matrix appears | Fade in + scale from 0.96 | `--dur-base` |
| Matrix disappears | Fade out + scale to 0.98 | `--dur-fast` |
| Row operation | Source row ghost (`opacity .5` clone) travels along the arrow onto target row, then target cells do the value change | ghost 360ms then value change 480ms (total ≤ 900ms; a "compound step") |
| Highlight band moves (current row/col) | Band translates to new row/col | `--dur-base` |
| `.cell--changed` pulse | Box-shadow ring 0 → 6px → 0 of `--role-changed-line` at 40% | 600ms, once |

Rules:
- Default per-step transition budget: **480ms**, max 900ms for compound steps.
- Going **backwards** (prev / scrub left) plays the same transitions reversed at `--dur-fast`; jumping more than one step (timeline click) skips intermediate animations and does a single 200ms crossfade to the target state.
- If the user presses Next during an animation, finish the current animation immediately (`animation.finish()`) and start the next. Never queue more than one.
- Speed multiplier (section 2.5) scales all durations: `duration / speed`.
- `prefers-reduced-motion: reduce` **or** the in-app "Reduce motion" toggle: all transforms disabled, durations → 0 except a ≤120ms opacity crossfade for value changes (so changes are still perceptible); the pulse becomes a static ring that persists for the step. Set `--motion-scale: 0` and check it in JS (`matchMedia('(prefers-reduced-motion: reduce)')`).

### 2.5 Controls bar

`.step-controls`, single row, centered under the stage, height 48px, buttons 40×40 (44×44 on touch, `@media (pointer: coarse)`):

```
[⏮ First] [◀ Prev] [▶ Play / ❚❚ Pause] [Next ▶] [Last ⏭]   Step 4 / 12   Speed [0.5× 1× 1.5× 2×]   [⟲ Reduce motion]
```

- Icon buttons with `aria-label` ("First step", "Previous step", "Play", "Pause", "Next step", "Last step"). Play/Pause is one toggle button with `aria-pressed`.
- Primary emphasis only on Play (filled accent); others are ghost buttons.
- Disabled states: Prev/First at step 0, Next/Last at final step (use `aria-disabled="true"` and keep focusable so focus doesn't drop).
- Step counter `.step-counter`: "Step 4 of 12", tabular numerals.
- Speed: segmented control (`role="radiogroup"`), values 0.5×, 1× (default), 1.5×, 2×. Autoplay dwell per step = `(transition + 1400ms) / speed`, i.e. a step stays on screen ~1.9s at 1×.
- Autoplay stops at the last step and the Play button becomes "Replay" (⟲). Any manual navigation pauses autoplay.
- Below 480px: First/Last move into an overflow "⋯" menu with Speed and Reduce motion.

### 2.6 Timeline / scrubber

`.step-timeline` under the controls, full stage width.

- A horizontal track with one tick per step (`.step-timeline__tick`, 8px dot; current = 12px accent dot with ring; visited = accent at 50%; future = `--color-border-strong`).
- Steps are grouped by `Step.group`: each group is a labeled segment (`.step-timeline__group`, label above in `--text-xs` uppercase muted, e.g. "λ-matrix", "Expand row 1", "Collect terms"). Groups separated by 12px gap.
- Implemented as `role="slider"` with `aria-valuemin=1`, `aria-valuemax=n`, `aria-valuenow=i`, `aria-valuetext="Step 4 of 12: Row 2 × Column 1"`. Click/tap a tick → jump. Drag scrubs (jumps with 200ms crossfade, no full animation). Hovering a tick shows a tooltip with the step title.
- If n > 40, ticks become a continuous bar with group segments only; scrubbing still steps discretely.

### 2.7 Explanation panel

`.explain-panel`, card (`--color-surface`, `--radius-lg`, `--shadow-sm`, padding `--space-5`):

- **Step title** (H2 visually `--text-lg` 600) — same as `Step.title`.
- **Narration** (`--text-md`, max-width 65ch): one or two plain sentences. Role words in narration are wrapped in `.role-word--pivot` etc.: same ink color as the role and an underline style (pivot: double underline, current: dashed, result: solid thick, changed: dotted) so the link between text and cells is not color-only.
- **Formula** (`.explain-panel__math`, KaTeX display mode) — the arithmetic of this step, e.g. `c_{21} = 4\cdot 1 + 5\cdot 0 + 6\cdot 2 = 16`. In formulas, terms can be colored with `\htmlClass{tex-pivot}{...}` (enable KaTeX `trust` for `\htmlClass` only).
- **So far** box (`.explain-panel__sofar`, `--color-sunken`, `--radius-md`): running result (partial determinant sum, polynomial collected so far, eigenvalues found, orthonormal vectors found).
- "Why?" disclosure (`<details class="explain-why">`): optional 2–4 sentence theory note per step group. Closed by default.

### 2.8 Keyboard shortcuts

Active when focus is anywhere on the page except inside text inputs / textareas / selects (check `event.target`).

| Key | Action |
|---|---|
| `→` / `L` | Next step |
| `←` / `H` | Previous step |
| `Space` / `K` | Play / Pause (prevent page scroll) |
| `Home` / `End` | First / last step |
| `Shift + →` / `Shift + ←` | Next / previous group |
| `+` / `-` | Speed up / down |
| `M` | Toggle reduce motion |
| `?` | Open shortcuts dialog |
| `Esc` | Close dialog / pause |

The timeline slider, when focused, also takes `←/→/Home/End/PageUp/PageDown` (PageUp/Down = groups). A shortcuts dialog (`<dialog class="shortcuts-dialog">`) lists these; footer hint "Press ? for shortcuts".

---

## 3. Per-feature visual design

### 3.1 Matrix multiplication (`/multiply.html`)

Input: A (m×n) and B (n×p), with the inner dimension linked: changing A's columns changes B's rows (show a link icon between the two size controls and the text "inner sizes must match"). Max 5×5 each.

Stage layout ("textbook layout" on ≥768px): B placed above-right, A at left, C = AB below B and right of A, so row i of A and column j of B visually intersect at c_ij:

```
            [  B  ]
   [  A  ]  [  C  ]
```

On <768px: `A · B = C` stacked vertically.

Steps:
1. Intro: dimension check — labels `m×n · n×p → m×p`, inner `n`s highlighted result-green, C shown as placeholders (`?`).
2. For each c_ij (one step per entry; for ≤3×3 also optional "detail mode" with one step per product term, toggle `Show each product` in options, default ON for ≤3×3):
   - Row i of A: `.cell--current` + row band; column j of B: `.cell--current` + column band. Thin dashed guide lines (SVG) extend the row and column to c_ij.
   - In detail mode, the k-th pair aᵢₖ, bₖⱼ becomes `.cell--operand` with the same index badge; a running sum chip (`.dot-sum`) floats next to c_ij: `4·1 + 5·0 + 6·2`, each new term fading in, then `= 16`.
   - c_ij: placeholder → `.cell--result` with value slide-in. Previous result cells keep a resting style (no fill, normal ink) so only the current one is green.
3. Final: whole C gets a 1-shot result outline; explanation shows `AB` in KaTeX.

Explanation example: "Entry (2,1) is row 2 of A dotted with column 1 of B." Formula: `c_{21} = \sum_k a_{2k} b_{k1} = 4\cdot1 + 5\cdot0 + 6\cdot2 = 16`.

### 3.2 Determinant (`/determinant.html`)

Method tabs at page head (`role="tablist"`): **Cofactor expansion** | **Row reduction**. Switching methods keeps the matrix and resets to step 0. Max size 5×5 for row reduction; 4×4 for cofactor (show a note: "Cofactor expansion of 5×5 has 120 terms — try row reduction").

**Cofactor expansion**

- Options: expansion row/column selector (default "Auto: row/col with most zeros"; explicit choice R1…Rn, C1…Cn).
- Stage has two regions: the matrix (left / top) and the **expansion tree** (`.expansion-tree`, right / below).
- Steps per term j:
  1. Expansion entry a₁ⱼ → `.cell--pivot`; the rest of its row and column → `.cell--eliminated` (hatch + strike).
  2. The remaining cells FLIP-move into a new smaller matrix (the minor M₁ⱼ) that lands as a child node in the tree. The node shows sign and coefficient: `(+1)·a₁₁·det(M₁₁)` with a sign chip (`.sign-chip--pos` "+" / `.sign-chip--neg` "−"; show the checkerboard sign pattern as a faint overlay on the original matrix during step 1 of each term: `+ − +` in `--text-xs` in each cell corner).
  3. Zero entries: the term is shown, marked "= 0, skip" and collapsed immediately (teaches why zeros help).
- Recursion: minors of size >2 expand as nested children (tree depth ≤ 3). 2×2 minors resolve in one step: show `ad − bc` with the diagonals drawn as two SVG arrows (main diagonal solid result-green, anti-diagonal dashed pivot-amber).
- Tree layout: top-down on ≥1024px (root → children horizontally), left-indented list on smaller screens (`.expansion-tree--list`). Nodes: `.tree-node` card, `--radius-md`, compact matrices. The current node has the focus ring style in accent; resolved nodes collapse to their value chip (`det = −3`) with a ✓.
- Final: values bubble up: each parent's sum is shown term by term in the So-far box: `\det A = 2(−3) − 1(4) + 0 = −10`.

**Row reduction**

- Steps: choose pivot (`.cell--pivot`, column below pivot `.cell--current`), optional row swap (two rows swap position with FLIP, label `R_1 \leftrightarrow R_2`, determinant factor chip `×(−1)`), elimination per row (row op arrow + `.cell--changed` cells; created zeros become `.cell--zero`), scaling if used (`×c` factor tracked).
- A **factor tracker** (`.det-factors`) above the matrix: chips for each factor applied (`×(−1)` swap, `÷3` scale), so the user sees how det changes.
- Final: diagonal cells highlighted `.cell--result`, explanation: `\det A = (-1)\cdot 2 \cdot 3 \cdot (-\tfrac{5}{3}) = 10`.

### 3.3 Characteristic polynomial (`/charpoly.html`)

Max 4×4 (polynomial entries get wide). Steps by group:

1. **"Form A − λI"**: show A, then I scaled to λI (diagonal cells pivot-amber with `λ`), a `−` operator, and the result: off-diagonal cells copy over (FLIP move from A), diagonal cells morph from `a` to `a − λ` (value-change animation; cells widen to `--cell-size-wide`). Label `A - \lambda I`.
2. **"Take the determinant"**: brackets morph into determinant bars (200ms), label becomes `\det(A - \lambda I)`.
3. **"Expand"**: reuse the cofactor expansion pattern (3.2) with polynomial entries, defaulting to the row/col with most zeros. 2×2 minors show `(a−λ)(d−λ) − bc`.
4. **"Multiply out"**: each term expands; in the explanation panel KaTeX shows the expanded term, with like powers of λ color-coded by **degree** using a polynomial-term palette (`--poly-0` … `--poly-4`) **and** aligned into columns (λ³ | λ² | λ | const) in a `.poly-table` so color isn't the only signal.
5. **"Collect terms"**: terms slide down into the poly-table columns (FLIP), then each column sums to a single coefficient.
6. **Result**: `p(\lambda) = -\lambda^3 + 4\lambda^2 - \lambda - 6` in display KaTeX, with sanity checks as chips: "coefficient of λⁿ⁻¹ = ±tr(A) ✓", "constant = det(A) ✓". If the roots are rational, show "Factored: (λ−2)(λ+1)(λ−3)" and a CTA button "Diagonalize this matrix →" linking to Jordan with the same matrix.

Convention note in the "Why?" disclosure: we use det(A − λI); det(λI − A) differs by (−1)ⁿ.

### 3.4 Diagonalization & Jordan form (`/jordan.html`)

Max 4×4. Supported scope note under the input: "Exact for matrices with rational eigenvalues; presets cover diagonalizable, defective (Jordan) and repeated-eigenvalue cases." If eigenvalues are irrational/complex, show an inline info message (not an error): "This matrix has non-rational eigenvalues — try a preset." (Tech Lead may extend.)

Stage is organized in phases, each a timeline group:

1. **Eigenvalues**: compact recap of p(λ) (link "see full derivation" to charpoly page with matrix), roots listed as `.eigen-chip`s: `λ₁ = 2 (alg. mult. 2)`. Each eigenvalue gets an identity color from the vector palette (`--vec-1`…`--vec-4`) + its subscript, used consistently everywhere after.
2. **Eigenvectors per λ**: form A − λᵢI (diagonal morph, as charpoly), row-reduce it (compact version of determinant row-reduction steps, each a step), show RREF with **free variable columns** marked `.cell--pivot`-free (dashed amber outline + "free" tag), then basis vectors of the null space appear as column vectors tagged with the λ's color. Show "geo. mult. = 1 < alg. mult. = 2 → not diagonalizable, need a chain" as a callout (`.callout--info`) when defective.
3. **Generalized chains (Jordan case)**: solve (A − λI)v₂ = v₁; visual: a chain diagram `.jordan-chain` → `v₁ ← (A−λI) ← v₂` with arrows, each vector as a small column matrix. Steps: set up augmented matrix [A − λI | v₁], row-reduce, pick solution.
4. **Assemble P**: eigenvectors / chain vectors FLIP-fly from their positions into the columns of P, in order (chain order v₁, v₂ for each block). Column headers above P show the λ chip.
5. **Assemble J**: diagonal cells fill with λ values (matching colors), superdiagonal `1`s appear inside Jordan blocks; each Jordan block outlined (`.jordan-block`, 2px `--role-result-line` rounded rect). For diagonalizable matrices title the matrix **D** instead of J.
6. **Compute P⁻¹**: optional collapsed sub-sequence: [P | I] → [I | P⁻¹] via row reduction (compact). Collapsed by default into one step with a "Show steps" link that expands the timeline group.
7. **Verify**: show `A = P J P^{-1}` as three matrices; multiply PJ then (PJ)P⁻¹ in fast-forward (per-entry results only, no detail mode); final matrix compared to A cell-by-cell, each matching cell gets ✓ and `.cell--result`. Final banner: "Verified: A = PJP⁻¹".

### 3.5 Orthonormal basis — Gram–Schmidt (`/gram-schmidt.html`)

Input: a set of k vectors in ℝⁿ, entered as **columns** of a matrix (n = 2 or 3 for the diagram; up to n = 4, k ≤ 4 allowed with the diagram hidden and replaced by a note "Diagram available for 2D and 3D"). Size controls read "Dimension n" and "Number of vectors k". Linearly dependent inputs are handled: the step shows "v₃ − proj = 0 → v₃ depends on earlier vectors, skipped" with a warning callout.

Stage: split horizontally on ≥1024px — **vector diagram** (left, 1:1 aspect, min 320px) + **vector column panel** (right, the vᵢ, uᵢ, eᵢ as column matrices). Stacked on smaller screens (diagram first).

Diagram (`.vec-diagram`, SVG for 2D, SVG with simple orthographic 3D projection for 3D — no WebGL dependency):
- Grid: light lines `--color-grid`, axes `--color-axis` 1.5px with x/y/z labels. 3D: isometric-ish default view (yaw 35°, pitch 25°), drag to rotate (pointer events), buttons "Reset view" and keyboard rotate with arrow keys when the diagram is focused (`tabindex="0"`, `aria-label="3D vector diagram, use arrow keys to rotate"`). Auto-fit scale to the largest vector with 15% padding.
- Vector styles (each vector has a color AND a line style AND a text label at the tip):
  - Input vᵢ: `--vec-i` color, 2px, **dashed** (6 4), label `v₁`.
  - Orthogonal uᵢ: `--vec-i`, 3px **solid**, label `u₁`.
  - Unit eᵢ: `--vec-i`, 3.5px solid with a filled circle at the tip in addition to the arrowhead, label `e₁`. The unit circle (2D) / unit sphere wireframe (3D, 3 great circles) drawn faint so "length 1" is visible.
  - Projection projᵤ(v): `--vec-proj` color, 2px **dotted**, plus a dashed perpendicular drop line from the tip of v to the line spanned by u, and a small right-angle marker (8px square) at the foot.
  - Span of previous e's (when k≥3 in 3D): translucent plane `--color-span-fill` (accent at 12% opacity) with border.
- Animated steps for each vᵢ:
  1. Highlight vᵢ (others dim to 35% opacity).
  2. For each previous eⱼ: draw projection (dotted vector grows from origin along eⱼ, 480ms), drop line + right angle marker. Explanation: `\text{proj}_{e_1} v_2 = \langle v_2, e_1\rangle e_1 = \tfrac{3}{\sqrt{2}} e_1`.
  3. Subtract: the projection vector translates to the tip of vᵢ reversed (head-to-tail) and the result uᵢ is drawn from origin; vᵢ fades to ghost.
  4. Normalize: uᵢ scales to unit length (animate length; ‖uᵢ‖ shown as a dimension label along the vector before scaling), becomes eᵢ.
  5. Orthogonality check chip: `⟨e₂, e₁⟩ = 0 ✓`.
- Column panel mirrors each step numerically (cells with roles: the vector being processed `.cell--current`, new values `.cell--changed`, final e's `.cell--result`). Exact values with radicals shown in KaTeX (`\tfrac{1}{\sqrt{2}}`), decimal approximation in muted `--text-xs` beneath.
- Final: matrix Q = [e₁ e₂ …] assembled (FLIP from panel), and check `QᵀQ = I` shown as a small identity with ✓.

---

## 4. Design tokens

Single source: `src/styles/tokens.css`. All component CSS references tokens only (no raw hex in components). Contrast values below were computed (WCAG 2.x relative luminance) for text on `--color-surface` and on `--color-bg`; all text pairs ≥ 4.5:1, all non-text UI (borders of inputs, role lines, focus ring, vector strokes) ≥ 3:1.

```css
/* ==== tokens.css ==== */
:root {
  color-scheme: light;

  /* --- Neutrals (light) --- */
  --color-bg:            #F7F7F4;  /* page */
  --color-surface:       #FFFFFF;  /* cards, panels */
  --color-sunken:        #F0F0EB;  /* inset areas, placeholders, so-far box */
  --color-border:        #D5D7DC;  /* decorative dividers only (not for inputs) */
  --color-border-strong: #868D9A;  /* input borders, ticks: 3.3:1 on surface */
  --color-grid:          #E6E7EA;  /* diagram grid */
  --color-axis:          #646B78;
  --text:                #1B1F27;  /* 16.5:1 */
  --text-muted:          #4A5161;  /* 7.9:1 */
  --text-faint:          #646B78;  /* 5.0:1 on bg */
  --color-accent:        #2952CC;  /* links, primary buttons, current tick: 6.6:1 */
  --color-accent-hover:  #1F43AD;
  --color-on-accent:     #FFFFFF;  /* 6.6:1 on accent */
  --color-accent-soft:   #E6EDFF;
  --color-focus:         #2952CC;
  --color-error:         #B42318;  /* 6.6:1 */
  --color-error-fill:    #FDECEA;
  --color-warning:       #8A4B00;
  --color-warning-fill:  #FFF4D6;
  --color-success:       #0B6B3A;
  --color-success-fill:  #E3F7EC;
  --color-span-fill:     rgb(41 82 204 / 0.12);

  /* --- Step roles (light) --- */
  --role-pivot-fill:    #FFEFC2;
  --role-pivot-line:    #A66300;  /* 4.8:1 on surface */
  --role-pivot-ink:     #8A4B00;  /* 6.0:1 on fill */
  --role-current-fill:  #DCE7FF;
  --role-current-line:  #2952CC;
  --role-current-ink:   #1D44B8;  /* 6.6:1 on fill */
  --role-result-fill:   #D6F5E3;
  --role-result-line:   #138A4C;  /* 4.4:1 on surface */
  --role-result-ink:    #0B6B3A;  /* 5.7:1 on fill */
  --role-changed-fill:  #EEE3FF;
  --role-changed-line:  #7C3AED;
  --role-changed-ink:   #6A2FC2;  /* 6.1:1 on fill */
  --role-elim-fill:     #ECEDEF;
  --role-elim-line:     #C9CCD2;  /* hatch */
  --role-elim-ink:      #5B6270;  /* 5.2:1 on fill */

  /* --- Vectors / eigenvalue identity colors (light) --- */
  --vec-1:    #2952CC;  /* blue   6.6:1 */
  --vec-2:    #C2410C;  /* orange 5.2:1 */
  --vec-3:    #0F7B6C;  /* teal   5.2:1 */
  --vec-4:    #7C3AED;  /* violet 5.7:1 */
  --vec-proj: #8A4B00;  /* amber-brown 6.8:1 */

  /* --- Polynomial degree colors (paired with column alignment) --- */
  --poly-0: #4A5161;  /* constant */
  --poly-1: #0F7B6C;  /* λ */
  --poly-2: #C2410C;  /* λ² */
  --poly-3: #2952CC;  /* λ³ */
  --poly-4: #7C3AED;  /* λ⁴ */

  /* --- Typography --- */
  --font-sans: "Inter", "Segoe UI", system-ui, -apple-system, Roboto, "Helvetica Neue", Arial, sans-serif;
  --font-math-num: "STIX Two Text", "Latin Modern Math", "Cambria Math", "Cambria", Georgia, serif;
  --font-mono: "JetBrains Mono", ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace;
  --text-xs:  0.75rem;   /* 12 */
  --text-sm:  0.875rem;  /* 14 */
  --text-md:  1rem;      /* 16 base */
  --text-lg:  1.25rem;   /* 20 */
  --text-xl:  1.5rem;    /* 24 */
  --text-2xl: 2rem;      /* 32 */
  --text-3xl: clamp(2.25rem, 1.6rem + 2.4vw, 3.25rem); /* hero H1 */
  --leading-tight: 1.2;
  --leading-normal: 1.55;
  --weight-regular: 400;
  --weight-medium: 500;
  --weight-semibold: 600;
  --weight-bold: 700;

  /* --- Spacing (4px base) --- */
  --space-1: 0.25rem;  /* 4 */
  --space-2: 0.5rem;   /* 8 */
  --space-3: 0.75rem;  /* 12 */
  --space-4: 1rem;     /* 16 */
  --space-5: 1.25rem;  /* 20 */
  --space-6: 1.5rem;   /* 24 */
  --space-8: 2rem;     /* 32 */
  --space-10: 2.5rem;  /* 40 */
  --space-12: 3rem;    /* 48 */
  --space-16: 4rem;    /* 64 */

  /* --- Sizes --- */
  --cell-size: 3rem;
  --cell-size-compact: 2.25rem;
  --cell-size-wide: 4.5rem;
  --control-h: 2.5rem;       /* 40 */
  --control-h-touch: 2.75rem;/* 44 */

  /* --- Radii --- */
  --radius-sm: 4px;    /* cells, inputs */
  --radius-md: 8px;    /* buttons, chips, tree nodes */
  --radius-lg: 14px;   /* cards, panels */
  --radius-pill: 999px;

  /* --- Shadows (light) --- */
  --shadow-sm: 0 1px 2px rgb(16 24 40 / 0.06), 0 1px 3px rgb(16 24 40 / 0.08);
  --shadow-md: 0 4px 8px -2px rgb(16 24 40 / 0.08), 0 2px 4px -2px rgb(16 24 40 / 0.06);
  --shadow-lg: 0 12px 24px -6px rgb(16 24 40 / 0.14), 0 4px 8px -4px rgb(16 24 40 / 0.08);
  --focus-ring: 0 0 0 2px var(--color-surface), 0 0 0 4px var(--color-focus);

  /* --- Motion --- */
  --motion-scale: 1;              /* set to 0 for reduced motion */
  --dur-instant: 120ms;
  --dur-fast: 200ms;
  --dur-base: 480ms;
  --dur-slow: 560ms;
  --dur-step-dwell: 1400ms;       /* autoplay pause after transition at 1x */
  --ease-standard: cubic-bezier(0.2, 0, 0, 1);
  --ease-emphasized: cubic-bezier(0.3, 0, 0, 1.0);
  --ease-exit: cubic-bezier(0.3, 0, 1, 1);

  /* --- Layers --- */
  --z-sticky: 10;
  --z-dock: 20;
  --z-popover: 30;
  --z-dialog: 40;
}

/* Dark theme: system preference unless user forced light */
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) { /* same block as [data-theme="dark"] below */ }
}

:root[data-theme="dark"] {
  color-scheme: dark;
  --color-bg:            #0F1218;
  --color-surface:       #171B23;
  --color-sunken:        #11151C;
  --color-border:        #2C3340;
  --color-border-strong: #5F6878;  /* 3.1:1 on surface */
  --color-grid:          #232935;
  --color-axis:          #8B93A3;
  --text:                #E8EAF0;  /* 14.3:1 */
  --text-muted:          #A9B0BF;  /* 7.9:1 */
  --text-faint:          #8B93A3;  /* 5.6:1 */
  --color-accent:        #7FA2FF;  /* 7.0:1 */
  --color-accent-hover:  #A3BDFF;
  --color-on-accent:     #0F1218;  /* 7.6:1 */
  --color-accent-soft:   #1A2B55;
  --color-focus:         #A3BDFF;
  --color-error:         #FF8A80;
  --color-error-fill:    #3A1614;
  --color-warning:       #FFC857;
  --color-warning-fill:  #3A2C0A;
  --color-success:       #6EE0A0;
  --color-success-fill:  #0E3524;
  --color-span-fill:     rgb(127 162 255 / 0.14);

  --role-pivot-fill:    #3A2C0A;
  --role-pivot-line:    #E0A526;
  --role-pivot-ink:     #FFC857;  /* 8.8:1 on fill */
  --role-current-fill:  #1A2B55;
  --role-current-line:  #7FA2FF;
  --role-current-ink:   #9DB8FF;  /* 7.1:1 */
  --role-result-fill:   #0E3524;
  --role-result-line:   #3FBF7A;
  --role-result-ink:    #6EE0A0;  /* 8.3:1 */
  --role-changed-fill:  #2E1F4D;
  --role-changed-line:  #A97BFF;
  --role-changed-ink:   #C9A8FF;  /* 7.4:1 */
  --role-elim-fill:     #1E232C;
  --role-elim-line:     #343B48;
  --role-elim-ink:      #8B93A3;  /* 5.1:1 */

  --vec-1:    #7FA2FF;
  --vec-2:    #FF9A5C;
  --vec-3:    #4FD1C0;
  --vec-4:    #C9A8FF;
  --vec-proj: #FFC857;

  --poly-0: #A9B0BF;
  --poly-1: #4FD1C0;
  --poly-2: #FF9A5C;
  --poly-3: #7FA2FF;
  --poly-4: #C9A8FF;

  --shadow-sm: 0 1px 2px rgb(0 0 0 / 0.4);
  --shadow-md: 0 4px 10px -2px rgb(0 0 0 / 0.5);
  --shadow-lg: 0 14px 28px -6px rgb(0 0 0 / 0.6);
}

@media (prefers-reduced-motion: reduce) {
  :root { --motion-scale: 0; }
}
:root[data-motion="reduced"] { --motion-scale: 0; }
```

Implementation note: CSS can't share one declaration block between a media query and an attribute selector, so either duplicate the dark block inside `@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { ... } }` (build step or copy) or resolve the theme in a tiny inline `<head>` script that always sets `data-theme` before first paint (preferred: avoids flash, and keeps one block). In the media query fallback, still include the full duplicate for no-JS.

### 4.1 Typography rules

- Base: `--font-sans`, 16px, `--leading-normal`, `--text` on `--color-bg`.
- Headings: H1 `--text-3xl`/700 (landing) or `--text-2xl`/700 (feature pages), H2 `--text-xl`/600, H3 `--text-lg`/600, `--leading-tight`, `letter-spacing: -0.01em` on H1/H2.
- Matrix cells & numeric UI (step counter, matrix input): `--font-math-num` with `font-variant-numeric: tabular-nums lining-nums`. Self-host **STIX Two Text** (OFL) woff2 subset (digits, `/ − + . λ √`) and **Inter** (variable, latin subset). `font-display: swap`.
- Use the real minus sign `−` (U+2212) in displayed values, never hyphen.
- **KaTeX**: self-host KaTeX CSS + fonts (pin version, e.g. 0.16.x). Render with `throwOnError: false`, `output: "htmlAndMathml"` (MathML gives screen readers the math). KaTeX inherits `color`, so role-colored terms work via `\htmlClass`. Display math size: `1.15em`.

### 4.2 Component basics

- **Buttons** (`.btn`): height `--control-h`, padding `0 --space-4`, `--radius-md`, `--text-sm` 600. Variants: `.btn--primary` (accent fill, on-accent text), `.btn--secondary` (surface, 1px `--color-border-strong`), `.btn--ghost` (transparent, hover `--color-accent-soft`), `.btn--icon` (square). Disabled: 45% opacity + `cursor: not-allowed`.
- **Chips** (`.chip`): `--radius-pill`, `--text-xs` 600, padding `2px 8px`; variants per role and per vector color.
- **Callouts** (`.callout--info|warning|error|success`): left 4px bar in the strong color, fill in the `-fill` color, icon + text (never color only).
- **Cards/panels**: surface, 1px `--color-border`, `--radius-lg`, `--shadow-sm`.

---

## 5. Matrix input component

Class root: `.matrix-input`. Used for A, B, and Gram–Schmidt vector sets.

### 5.1 Anatomy

```
 A                                   [Presets ▾] [🎲 Randomize] [Clear]
 Rows [− 3 +]  ×  Cols [− 3 +]
 ┌                    ┐
 │ [ 2 ] [ -1 ] [ 0 ] │
 │ [ 1 ] [ 3/4] [ 5 ] │
 │ [ 0 ] [ 2.5] [ 1 ] │
 └                    ┘
 ⓘ Integers, decimals (2.5) or fractions (3/4).
 [ Visualize ▶ ]
```

### 5.2 Size selectors

- Steppers (`.size-stepper`): `−` button, a read-only number, `+` button; wrapped in `role="group"` with `aria-label="Rows"`. Range per feature: multiply 1–5, determinant 2–5 (cofactor 2–4), charpoly 2–4, Jordan 2–4, Gram–Schmidt n 2–4, k 1–4 (k ≤ n).
- Square-only features (det, charpoly, Jordan) show a single "Size n×n" stepper.
- Resizing preserves existing values in the top-left block; new cells are filled with `0` (shown in `--text-faint` until edited). Changing size invalidates the visualization: stage shows a stale overlay "Matrix changed — press Visualize" (`.stage--stale`, 60% opacity + centered button).

### 5.3 Cells

- `<input type="text" inputmode="decimal" autocomplete="off" spellcheck="false">` (not `type=number`: fractions need `/`). Mobile: `inputmode="text"` fallback is OK if a slash key is unavailable; provide a small "a/b" helper key button when focused on coarse pointers.
- Size: `--cell-size` × `--cell-size` (min 44px on touch), `--radius-sm`, 1px `--color-border-strong`, centered text `--font-math-num`, `--text-md`. Focus: border accent 2px + `--focus-ring`.
- `aria-label="A row 2 column 3"`. Grid wrapped in `role="grid"`-free plain group (`role="group" aria-label="Matrix A entries"`); avoid ARIA grid complexity, but implement **arrow-key navigation**: ←/→/↑/↓ move between cells when the caret is at the start/end of the text (or always with `Ctrl`/`Alt`), `Enter` moves down (like a spreadsheet), `Tab` follows row-major order.
- Selecting all text on focus (`input.select()`), so typing replaces.

### 5.4 Accepted syntax & validation

Accepted (trim whitespace, allow unicode minus `−` as `-`):
- Integer: `-?\d+` → e.g. `-12`
- Decimal: `-?\d*\.\d+` or `-?\d+\.` → `2.5`, `.5`, `-0.25` (converted to an exact fraction internally: `2.5 → 5/2`)
- Fraction: `-?\d+\s*/\s*-?\d+` with nonzero denominator → `3/4`, `-1/3`
- Empty cell → treated as invalid on Visualize (not silently 0) — except freshly created resize cells which hold `0`.
- Limits: |value| ≤ 999, decimals ≤ 4 places, denominators ≤ 999 (keeps steps readable). Out-of-range → error.

Validation timing: validate on `blur` and on Visualize; while typing, only clear an existing error once valid (don't nag mid-typing).

States (`.matrix-input__cell` modifiers):

| State | Visual | Text |
|---|---|---|
| Default | 1px `--color-border-strong` | — |
| Focus | 2px accent + focus ring | — |
| Valid & normalized | brief 200ms `--color-success-fill` flash; fractions reduced on blur (`6/8 → 3/4`) | — |
| `.is-invalid` | 2px `--color-error` border, `--color-error-fill` background, ⚠ icon in corner, `aria-invalid="true"` | Message below grid (`.matrix-input__error`, `--color-error`, `--text-sm`, linked via `aria-describedby`): "Row 2, column 3: “3//4” isn’t a number. Use 3, 2.5 or 3/4." |
| `.is-disabled` | sunken fill, faint text | — |

Errors for the whole matrix (dimension mismatch, Gram–Schmidt k > n, unsupported eigenvalues) appear as a `.callout--error` above the Visualize button. On Visualize with errors: focus moves to the first invalid cell, and an `aria-live="assertive"` summary announces "2 entries need fixing."

### 5.5 Presets & randomize

- **Presets** (`.preset-menu`, a `<select>` or menu button): 3–6 per feature, named by what they teach. Required:
  - Multiply: "2×2 · 2×2", "2×3 · 3×2", "Identity check", "Rotation · scale".
  - Determinant: "3×3 with a zero row-friendly column", "Needs a row swap", "Singular (det = 0)", "4×4 sparse".
  - Charpoly: "2×2 distinct", "3×3 triangular", "3×3 integer roots", "Rotation (complex roots)".
  - Jordan: "Diagonalizable 2×2", "Diagonalizable 3×3", "Repeated λ, still diagonalizable", "Jordan block 2×2 (defective)", "3×3 with one 2-block".
  - Gram–Schmidt: "2D basis", "3D basis", "3D with a dependent vector", "Already orthogonal".
- **Randomize** (`🎲`, `aria-label="Fill with random values"`): integers in [−5, 5] by default, with ~25% zeros for det/charpoly (readable expansions). For Jordan, randomize builds A = PJP⁻¹ from random small-integer P (det ±1) and integer eigenvalues so results stay exact. For Gram–Schmidt, guarantees linear independence. Cells animate a 120ms stagger fade-in of new values (none in reduced motion).
- **Clear**: sets all to empty and focuses (1,1).

### 5.6 URL state

Encode the input into the query string (`?A=2,1,0;1,3/4,5;0,2.5,1&method=row`) on Visualize, so states are shareable and charpoly → Jordan hand-off works. Read on load; invalid query → fall back to default preset with a dismissible info callout.

---

## 6. Responsive breakpoints

| Token | Range | Layout |
|---|---|---|
| `xs` | < 480px | Single column; 16px page gutters; controls docked at bottom (`position: sticky; bottom: 0`, surface + `--shadow-lg`); First/Last in overflow; `--cell-size: 2.5rem`, compact 2rem; expansion tree as indented list; feature grid 1 column. |
| `sm` | 480–767px | Single column; 20px gutters; full controls row; feature grid 1 column (2 if ≥ 600px via auto-fill). |
| `md` | 768–1023px | Input panel above stage (two-column inside the panel); multiply textbook layout enabled; 24px gutters. |
| `lg` | 1024–1199px | As md, but stage + explanation side by side (stage 2fr / explanation 1fr); GS diagram beside column panel; expansion tree top-down. |
| `xl` | ≥ 1200px | Full three-region layout (input sidebar 320px, stage, explanation under stage); 32px gutters; max-width 1360px. |

Media queries mobile-first: `@media (min-width: 480px)`, `768px`, `1024px`, `1200px`. Also `@media (pointer: coarse)` for 44px targets and `@media (hover: none)` to disable hover-only affordances (timeline tooltips become visible step title above the track).

No horizontal page scroll at any width; wide stage content scrolls inside `.stage` only.

---

## 7. Accessibility

Target: WCAG 2.2 AA.

### 7.1 Focus

- `:focus-visible { outline: none; box-shadow: var(--focus-ring); }` for all interactive elements; inputs use border + ring. Never remove focus indication. Ring ≥ 3:1 against adjacent colors in both themes (accent/`#A3BDFF` dark).
- Logical focus order: header → page head/tabs → input panel → Visualize → controls → timeline → explanation. "Skip to visualization" skip link first in the DOM.
- After Visualize, move focus to the step viewer heading (`tabindex="-1"`) so keyboard users land on the stage.
- Dialogs (`<dialog>`) trap focus and return it to the opener.

### 7.2 Live narration

- `.sr-narration` region: `<div aria-live="polite" aria-atomic="true" class="visually-hidden">`. On each step change set its text to: `"Step 4 of 12. Row 2 times column 1. 4 times 1 plus 5 times 0 plus 6 times 2 equals 16."` (`Step.narration`, written for speech: "times", "minus", "lambda", "determinant of", no symbols).
- During autoplay, narration still updates, but debounce: if a step is shown < 800ms (fast speed), announce only the step you stop on.
- The visible explanation panel is NOT itself a live region (avoid double reads).
- Validation summary uses `aria-live="assertive"`; everything else polite.

### 7.3 Semantics

- Rendered (stage) matrices: each `.matrix` has `role="table"` with `aria-label="Matrix A, 3 by 3"`, rows `role="row"`, cells `role="cell"`, and each cell's `aria-label` includes value and role words: "row 2 column 1, 16, result". Decorative glyphs, bands, hatch and SVG arrows are `aria-hidden="true"`.
- Diagram SVG: `role="img"` with an `aria-label` summarizing state, updated per step ("v2 and its projection onto e1; u2 is perpendicular to e1"), plus `<title>`.
- KaTeX output includes MathML (`htmlAndMathml`).
- Method tabs: proper `tablist/tab/tabpanel` with arrow-key switching.

### 7.4 Color independence

Every color-coded meaning has a second channel (already specified): role glyphs/patterns/borders (2.2), narration role-word underlines (2.7), vector line styles + tip labels (3.5), polynomial terms aligned in degree columns (3.3), sign chips with "+"/"−" text (3.2), eigenvalue chips with subscripts (3.4). Test in grayscale and with a deuteranopia simulator before release.

### 7.5 Other

- Respect `prefers-reduced-motion` (2.4) and offer an in-app toggle that persists (`localStorage['la-motion']`).
- Text resizes to 200% without loss; layout reflows at 320 CSS px width.
- Autoplay never starts by itself on page load (WCAG 2.2.2); the landing hero preview has a pause button and stops after 3 loops.
- Touch targets ≥ 44×44 on coarse pointers (24×24 minimum everywhere).
- `lang="en"` on `<html>`; page titles: "Determinant — Linear Algebra Visualized".

---

## 8. Class naming

BEM-ish: `.block`, `.block__element`, `.block--modifier`; state classes `.is-*` (`.is-invalid`, `.is-active`, `.is-playing`, `.is-stale`); JS hooks via `data-*` attributes (`data-cell-key`, `data-matrix-key`, `data-step`), never via styling classes.

Core blocks: `.site-header`, `.site-nav`, `.hero`, `.feature-grid`, `.feature-card`, `.feature-page`, `.page-head`, `.input-panel`, `.input-summary`, `.matrix-input`, `.size-stepper`, `.preset-menu`, `.step-viewer`, `.stage`, `.stage__op`, `.matrix`, `.matrix__label`, `.cell` (+ role modifiers), `.band--row/--col`, `.rowop-label`, `.step-controls`, `.step-counter`, `.step-timeline`, `.explain-panel`, `.role-legend`, `.expansion-tree`, `.tree-node`, `.sign-chip`, `.det-factors`, `.poly-table`, `.eigen-chip`, `.jordan-chain`, `.jordan-block`, `.vec-diagram`, `.callout`, `.chip`, `.btn`, `.shortcuts-dialog`, `.sr-narration`, `.visually-hidden`.

---

## 9. Acceptance checklist for QA (design)

- [ ] Every step changes at least one visible element and has a title + narration.
- [ ] Next/Prev/Space/Home/End work from anywhere outside inputs; timeline jump works by click, drag and keyboard.
- [ ] Transitions 400–600ms at 1× (compound ≤ 900ms); zero transforms with reduced motion (OS setting and toggle).
- [ ] Light and dark themes: all text ≥ 4.5:1, UI boundaries ≥ 3:1; theme persists; no flash on load.
- [ ] Roles distinguishable in grayscale.
- [ ] Inputs accept `3`, `-2`, `2.5`, `.5`, `3/4`, `−1/3`; reject `3//4`, `1/0`, `abc`, empty; errors are announced and linked.
- [ ] No horizontal page scroll at 320px; stage scrolls internally.
- [ ] Screen reader announces each step once, in plain words.
