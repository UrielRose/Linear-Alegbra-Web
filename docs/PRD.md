# Product Requirements Document: Linear Algebra Visualized

| | |
|---|---|
| Owner | Product Manager |
| Status | v1.1: aligned with `docs/DECISIONS.md` (D-1…D-14, A-1…A-13) |
| Changelog | v1.0 baseline. v1.1: PM rulings on the Tech Lead conflicts and QA ambiguities folded in (tie-break, step counts, sorting, GS zero vectors and rescaling, timing, WCAG 2.2, URL state, speeds, entry limit, perf measurement). |
| Source brief | `Instructions.md` |
| Platform | Static front-end only (no backend, no accounts, works offline after load) |

---

## 1. Vision

A website where a student types in a matrix (or vectors), presses one button, and watches a linear algebra procedure unfold **one step at a time**, exactly as they would do it by hand: clean fractions, highlighted entries, a sentence explaining *why* each step happens, and a short animation that shows how one matrix turns into the next.

The goal is to make the **process** visible, not just the answer.

## 2. Target users

| Persona | Need |
|---|---|
| **Undergraduate student** (primary): first LA course, doing homework or studying for an exam | Check a hand computation step by step and find where they went wrong. |
| **Self-learner**: no instructor available | Plain-language explanations that build intuition. |
| **Instructor / TA** (secondary) | Project a clean, step-by-step demo in class and share an example by link. |

Assumed knowledge: what a matrix and a vector are. Every term beyond that (pivot, minor, eigenvector, projection, and so on) is explained in the step text on first use.

## 3. Success criteria

1. **Coverage:** all five required features ship, each with a step-by-step view and a visual aid on every step (brief items 1–5).
2. **Correctness:** 100% of the QA reference cases (Section 7) produce the mathematically correct final result **and** correct intermediate steps.
3. **Exactness:** no floating-point values appear anywhere in the UI. All numbers are exact rationals, or exact surds where a square root is unavoidable (Gram–Schmidt norms, quadratic eigenvalues).
4. **Understandability:** every step has a 1–3 sentence explanation and highlights the entries it uses. In usability checks, a student can explain each step of a 3×3 determinant after watching it once.
5. **Performance:** for any supported input, results and all steps are ready in ≤ 300 ms on a mid-range laptop. Each single transition lasts 300–800 ms (design target 400–600 ms); a compound transition lasts at most 900 ms. Measured as a Node unit benchmark, best of 3 runs (A-12).
6. **Quality:** WCAG 2.2 AA, usable on a 360 px wide phone, and no console errors.

## 4. Global decisions (apply to all features)

| Topic | Decision |
|---|---|
| Number system | **Exact rational arithmetic** (big-integer numerator/denominator, always reduced, denominator > 0). |
| Accepted entry syntax | Integers (`-3`), fractions (`5/7`, `-2/4`→`-1/2`), finite decimals (`0.25`→`1/4`). Empty cells are invalid. No variables, no complex numbers, no expressions (`sqrt(2)`, `1+2`). |
| Size limits | Determinant, matrix multiplication, characteristic polynomial, Gram–Schmidt: up to **5×5** (5 vectors in ℚ⁵). Jordan/diagonalization: up to **4×4**. Minimum is 1×1 everywhere. |
| Entry magnitude | After reduction, each numerator and denominator has at most 6 digits (so `2/4` is fine and `0.0000001` = 1/10⁷ is rejected). Intermediate values are unbounded (big integers). |
| Irrational numbers | Shown only in exact symbolic form: `√a`, `p/q·√r` with the square factors pulled out of `r`, and `a ± b√d` for quadratic roots. Never as decimals. |
| Invalid input | Each bad cell is highlighted inline with a short message (for example "Enter an integer, fraction like 3/4, or decimal"). The Compute button is disabled until every cell is valid. |
| Determinism | The same input always produces the same steps, in the same order, with the same pivots. This lets QA use snapshot tests. |

---

## 5. Feature requirements

Each feature produces an ordered **step list**. Every step contains:
- a **title**,
- an **explanation** (plain language, 1–3 sentences),
- **math** rendered with KaTeX,
- a **visual state**: the matrix/vectors plus highlights,
- a **transition** from the previous state.

### F1. Determinant (brief item 3)

**User stories**
- US-DET-1: As a student, I enter a square matrix and see its determinant computed step by step, so I can check my homework.
- US-DET-2: As a student, I choose the method (row reduction or cofactor expansion), so I can practise the method my course uses.
- US-DET-3: As a student, I see *why* each row operation changes (or does not change) the determinant.

**Inputs:** a square n×n matrix, 1 ≤ n ≤ 5. Method:
- **Row reduction** (default),
- **Cofactor expansion** (n ≤ 4 only; for 5×5 the step count gets too large),
- **2×2 formula**, used automatically when n = 2 by both methods (no elimination or expansion steps are shown for 2×2),
- **Sarrus rule**, optional for n = 3.

**Steps: Row reduction (Gaussian elimination to upper-triangular form)**
1. Show A and state the goal: reach upper-triangular form while tracking how det changes.
2. For each column j = 1…n:
   a. **Pivot selection.** Pick the first row i ≥ j with a non-zero entry in column j.
      - If i ≠ j, show a **row swap** step: "R_j ↔ R_i, det changes sign". The running sign factor flips.
      - If no non-zero pivot exists, show a step "Column j has no pivot, so the matrix is singular and det = 0". Stop here and go to the final step.
   b. For each row k below the pivot with a non-zero entry, show an **elimination** step: "R_k ← R_k − (a_kj / a_jj)·R_j, det unchanged". Show the multiplier as a fraction.
3. Show the upper-triangular matrix U. Display det A = (−1)^s · ∏ u_ii, with the diagonal highlighted.
4. Final result card: det A = value. Include a note: "invertible" if the value is non-zero, "singular" if it is zero.

Row scaling is **not** used, so the bookkeeping stays simple: only swaps change the determinant.

**Steps: Cofactor (Laplace) expansion**
1. Show A. Choose the expansion row or column automatically: the one with the **most zeros** (ties: any row beats any column; among rows, or among columns, the lowest index wins). The user may override this choice.
2. Show the expansion formula Σ (−1)^{i+j} a_ij M_ij, with the checkerboard sign pattern overlaid on A.
3. For each term:
   - highlight a_ij,
   - strike out row i and column j,
   - animate the minor M_ij sliding out of A,
   - show the sign.
   Terms with a_ij = 0 are shown as "0 · M = 0, skipped".
4. Compute each minor recursively. 2×2 minors use ad − bc inline. 3×3 and larger minors appear as collapsible sub-step groups.
5. Sum the terms, then show the final result card.

**Visual aid:** the matrix grid is the centre of the view.
- Row swaps: the two rows physically exchange places.
- Eliminations: the pivot row is highlighted, the target row fades from its old values to its new ones, and the eliminated entry animates to 0.
- Cofactor: the deleted row and column fade out, the minor shrinks out of A into its own term, and a running-sum panel updates.

**Edge cases**
- 1×1: det = a₁₁ (single step).
- Zero matrix, or a matrix with a zero row/column: the result is 0. The explanation names the reason.
- A zero appears on the diagonal mid-elimination: swap with a lower row.
- Non-square input: impossible, because the size control for this feature only allows n×n.

**Acceptance criteria**
- [ ] DET-AC-01: For all reference matrices (1×1 to 5×5, including singular), the final determinant equals the expected exact rational.
- [ ] DET-AC-02: Row reduction never uses row scaling. Every row swap step states the sign change, and the final formula uses the correct (−1)^s.
- [ ] DET-AC-03: Every elimination step shows its multiplier as a reduced fraction, and the resulting row is correct.
- [ ] DET-AC-04: A singular matrix ends with det = 0, labelled "singular". With row reduction, the step that detects the missing pivot is shown.
- [ ] DET-AC-05: Cofactor expansion picks the row/column with the most zeros by default, and the user can override it.
- [ ] DET-AC-06: Cofactor terms with a_ij = 0 are shown as skipped. Sign pattern (−1)^{i+j} is correct for every term.
- [ ] DET-AC-07: Cofactor expansion is unavailable for 5×5, and the UI explains why.
- [ ] DET-AC-08: Both methods give the same determinant for the same input.
- [ ] DET-AC-09: Every step has an explanation and highlighted entries. Every step that changes the matrix has an animated transition from the previous step (automated in e2e). Overall animation quality is checked manually.
- [ ] DET-AC-10: A 2×2 input shows the ad − bc formula with a, b, c, d highlighted.

---

### F2. Matrix multiplication (brief item 4)

**User stories**
- US-MUL-1: As a student, I enter A (m×n) and B (n×p) and see how each entry of AB is built from a row of A and a column of B.
- US-MUL-2: As a student, if the sizes don't match, I get a clear explanation of the rule instead of a silent failure.
- US-MUL-3: As a student, I can skip the entry-by-entry detail and fill a whole row at once, once I understand the pattern.

**Inputs:** A is m×n and B is q×p, with 1 ≤ m, n, q, p ≤ 5. Each matrix has its own independent size control.

**Steps**
1. **Dimension check.** Show "(m×n)·(q×p)" with the inner dimensions highlighted.
   - If n = q: "inner dimensions match, result is m×p". Show an empty m×p result grid.
   - If n ≠ q: show an error state (see Edge cases). No further steps.
2. For each result entry c_ij, in row-major order:
   - highlight row i of A and column j of B,
   - show c_ij = Σ_k a_ik·b_kj with every product written out (for example `2·3 + (−1)·4 + 0·5`), then each product's value, then the sum,
   - the value drops into cell (i, j) of C.
3. Final step: show the complete C = AB, with A, B and C side by side.

Granularity toggle: **per entry** (default) or **per row of C**. The per-row mode produces m steps, each showing all of row i's dot products at once.

"Show each product" checkbox (`showProducts`, on by default for results up to 3×3): adds detail sub-steps for the individual products inside an entry step. These sub-steps do not count as entry steps.

**Visual aid:**
- Layout: A on the left, B on top, C at their intersection (the standard "falk scheme" layout), so row i of A and column j of B visibly meet at c_ij.
- The active row and column are colour-highlighted, with matched pairs a_ik ↔ b_kj connected by colour or index.
- The computed value animates into its cell.

**Edge cases**
- Dimension mismatch: a message such as "A has 3 columns but B has 2 rows. To multiply, the number of columns of A must equal the number of rows of B." The mismatched numbers are highlighted. If BA *is* defined, offer a "Try B·A instead" button.
- 1×n · n×1 gives a 1×1 result (dot product). n×1 · 1×p gives an outer product. Both must work.
- Zero and identity matrices work normally.

**Acceptance criteria**
- [ ] MUL-AC-01: For all reference pairs, C equals the expected exact product.
- [ ] MUL-AC-02: When n = q, the dimension-check step shows the correct result size m×p.
- [ ] MUL-AC-03: When n ≠ q, no product is computed, the error message names both mismatched numbers, and "Try B·A" appears only when p = m.
- [ ] MUL-AC-04: Per-entry mode produces exactly m·p entry steps, in row-major order, counted by step group/ID. With `showProducts` off, the total is m·p + 2 (dimension and final steps).
- [ ] MUL-AC-05: Each entry step shows all n products written out before the sum, and highlights exactly row i of A and column j of B.
- [ ] MUL-AC-06: Per-row mode produces exactly m row steps.
- [ ] MUL-AC-07: 1×n·n×1 and n×1·1×p cases compute correctly.
- [ ] MUL-AC-08: Fractions in inputs give reduced fractions in the output.

---

### F3. Characteristic polynomial (brief item 1)

**User stories**
- US-CP-1: As a student, I enter a square matrix and see how det(A − λI) is built and expanded into a polynomial.
- US-CP-2: As a student, I see the polynomial factored and its eigenvalues with multiplicities.
- US-CP-3: As a student, I see sanity checks (trace and determinant) that connect the coefficients to A.

**Inputs:** a square n×n matrix, 1 ≤ n ≤ 5.

**Convention:** p(λ) = det(A − λI). The page also shows the monic form det(λI − A) = (−1)ⁿ p(λ), with a note explaining the two conventions.

**Steps**
1. Show A.
2. Animate **A → A − λI**: "−λ" slides onto each diagonal entry. Off-diagonal entries are unchanged.
3. Expand det(A − λI) by cofactor expansion along the row or column with the most zeros, using the same rules as F1 cofactor (sign overlay, minor extraction).
   - n ≤ 3: every sub-step is shown inline.
   - n = 4, 5: minors of size ≥ 3 appear as collapsible sub-step groups.
   - Entries are polynomials in λ with rational coefficients.
4. **Simplify:** expand the products and collect like terms. Show the polynomial in descending powers of λ.
5. **Sanity check:** the λⁿ coefficient is (−1)ⁿ, the λⁿ⁻¹ coefficient is (−1)ⁿ⁻¹·tr(A), and the constant term is det(A). Each check is shown as a ticked line.
6. **Factor over ℚ:**
   - find the rational roots using the rational root theorem (list the candidates, test them, divide out by synthetic division, one step per root found),
   - remaining irreducible factors:
     - degree 2: show the roots via the quadratic formula in exact surd form (real irrational, `a ± b√d`, or complex, `a ± b√d·i`),
     - degree ≥ 3 with no rational roots: show the factor and note "no rational roots; roots not computed exactly".
7. **Result card:** p(λ) in expanded and factored form, and the eigenvalues with algebraic multiplicities. A "Continue to diagonalization" link pre-fills F4 (if n ≤ 4).

**Visual aid:**
- the λ-insertion animation,
- the cofactor expansion animation from F1,
- a "term collector" view where like powers of λ are colour-coded and merge together,
- a factor-tree view for the factoring step,
- a small plot of p(λ) over a real window around the real roots, with each real root marked (supporting visual only, not used for computation).

**Edge cases**
- 1×1: p(λ) = a − λ.
- Triangular or diagonal A: the explanation notes that the eigenvalues are the diagonal entries.
- Repeated roots: multiplicity is shown (for example (λ − 2)²).
- Complex or irrational roots: handled as described in step 6. Never shown as decimals.
- Zero matrix: p(λ) = (−λ)ⁿ.

**Acceptance criteria**
- [ ] CP-AC-01: For all reference matrices 1×1–5×5, the expanded p(λ) equals the expected polynomial (exact coefficients).
- [ ] CP-AC-02: The A − λI step changes only the diagonal entries.
- [ ] CP-AC-03: The trace and determinant sanity checks are shown and pass for every input.
- [ ] CP-AC-04: All rational roots are found with the correct algebraic multiplicities.
- [ ] CP-AC-05: For an irreducible quadratic factor, exact roots are shown (for example 1 ± √2, or ±i). No decimals appear anywhere.
- [ ] CP-AC-06: For an irreducible factor of degree ≥ 3, the "roots not computed exactly" message is shown and the page does not error.
- [ ] CP-AC-07: Both the det(A − λI) and det(λI − A) forms are shown and differ by (−1)ⁿ.
- [ ] CP-AC-08: For n ≤ 4, "Continue to diagonalization" opens F4 with the same matrix.

---

### F4. Diagonalization / Jordan form (brief item 2)

**User stories**
- US-JF-1: As a student, I enter a square matrix and learn whether it is diagonalizable, and if so find P and D with A = PDP⁻¹.
- US-JF-2: As a student, when A is not diagonalizable, I see why (geometric multiplicity is less than algebraic) and how the Jordan form J and the generalized eigenvectors are built.
- US-JF-3: As a student, I see the result verified (AP = PJ).

**Inputs:** a square n×n matrix, 1 ≤ n ≤ 4.

**Scope:** full Jordan/diagonalization is computed only when **every eigenvalue is rational**. Otherwise, see Edge cases.

**Steps**
1. **Characteristic polynomial:** a summary step showing p(λ), factored, with a link to expand the full F3 steps inline. List the eigenvalues λ₁ < λ₂ < … with algebraic multiplicities a(λ).
2. For each eigenvalue λ (in ascending order):
   a. Show A − λI.
   b. Row-reduce it to RREF. Each row operation is a sub-step, using the same row-operation animation as F1 (scaling is allowed here).
   c. Identify the free variables and write out the **eigenspace basis** (null space vectors with a 1 in their free variable, then scaled to primitive integer entries with a positive scale factor, so that free variable's entry stays positive).
   d. State the geometric multiplicity g(λ) = n − rank(A − λI) and compare it with a(λ).
3. **Diagonalizability verdict:**
   - If g(λ) = a(λ) for every λ: "A is diagonalizable." Go to step 4.
   - Otherwise, name the eigenvalue(s) where g < a, explain that there are not enough eigenvectors, and go to step 5.
4. **Diagonalizable path:** build P (eigenvector columns, grouped by eigenvalue in ascending order) and D = diag(λ's in matching order). Animate each eigenvector flying into its column of P and each λ into D. Go to step 6.
5. **Jordan path** (for each defective λ):
   a. Compute the ranks r_k = rank((A − λI)^k) for k = 1, 2, … until they stabilise. The table lists r₁…r_m, where m is the first k with r_k = n − a(λ). The repeated stable value is not shown again. Show the matrices and the rank table.
   b. Derive the number of blocks of size ≥ k: r_{k−1} − r_k (with r₀ = n). Show the block-size diagram (a Young-diagram style picture of the blocks).
   c. Build the Jordan chains:
      - for each block of size s, choose a vector v_s in ker((A − λI)^s) but not in ker((A − λI)^{s−1}), independent of the vectors already chosen,
      - then v_{s−1} = (A − λI)v_s, and so on, down to the eigenvector v₁.
      Each chain vector is its own step.
   d. Assemble P (chains ordered v₁, v₂, …, v_s per block) and J. Block order: eigenvalues ascending, then within an eigenvalue blocks by size descending. Use the convention with **1s on the superdiagonal**.
6. **Verification:** compute AP and PJ (or PD) and show they are equal, entry by entry with a green tick. Also show P⁻¹ and the identity A = PJP⁻¹.
7. **Result card:** J (or D), P, P⁻¹, and the verdict (diagonalizable / not diagonalizable with Jordan block sizes).

**Visual aid:**
- the RREF animations from F1,
- the eigenspace shown as a highlighted set of basis vectors,
- for n = 2 (and optionally n = 3), a geometric view: eigenvector lines drawn in the plane or space, with A applied as a smooth animated transformation that shows those vectors being stretched but not rotated,
- the block-structure diagram for Jordan,
- the "assembly" animation of vectors into P and eigenvalues into D/J.

**Edge cases**
- **Irrational or complex eigenvalues** (p has an irreducible factor of degree ≥ 2 over ℚ): show the characteristic polynomial and the exact eigenvalues (when quadratic), then the message: "This matrix has eigenvalues that are not rational numbers. Step-by-step Jordan form is supported only for matrices with rational eigenvalues." In addition:
  - if all eigenvalues are distinct (p squarefree), state "A is diagonalizable over ℂ (distinct eigenvalues)" without computing P,
  - offer the preset examples as alternatives.
- **n > 4:** the size control does not allow it. Tooltip: "Jordan form supports up to 4×4."
- Already diagonal: short verdict. Ascending order still applies: P = I only if the diagonal is already ascending. Otherwise P is the permutation matrix that sorts it (for example diag(3, −1) gives D = diag(−1, 3) and P = [[0,1],[1,0]]).
- Scalar matrix λI: diagonalizable, every vector is an eigenvector.
- Nilpotent matrix (for example a single Jordan block with eigenvalue 0): the Jordan path works.
- Singular A: works normally, with 0 as an eigenvalue.
- 1×1: trivially diagonal.

**Acceptance criteria**
- [ ] JF-AC-01: For every diagonalizable reference matrix, the verdict is "diagonalizable", D has the correct eigenvalues with multiplicity, and AP = PD holds exactly.
- [ ] JF-AC-02: For every non-diagonalizable reference matrix, the verdict names the eigenvalue(s) with g < a, J has the correct block sizes, and AP = PJ holds exactly.
- [ ] JF-AC-03: P is invertible in every successful case, and P⁻¹ is shown.
- [ ] JF-AC-04: Eigenvalue order is ascending, Jordan blocks are ordered by size descending within an eigenvalue, and 1s are on the superdiagonal.
- [ ] JF-AC-05: The geometric multiplicity shown equals n − rank(A − λI) for each λ.
- [ ] JF-AC-06: The rank sequence r_k and the derived block counts are displayed and correct for each defective λ.
- [ ] JF-AC-07: Matrices with irrational or complex eigenvalues show the "rational eigenvalues only" message, the exact eigenvalues for degree-2 irreducible factors only, and the ℂ-diagonalizable note exactly when p is squarefree (gcd(p, p′) = 1). Irreducible factors of degree ≥ 3 (and squares of quadratics, for example (λ² − 2)²) show the factor without roots. No error is thrown.
- [ ] JF-AC-08: Matrix size cannot exceed 4×4 in this feature.
- [ ] JF-AC-09: Eigenvectors are shown scaled to integer entries where possible.
- [ ] JF-AC-10: The verification step shows AP and PJ side by side, with matching entries ticked.

---

### F5. Orthonormal basis via Gram–Schmidt (brief item 5)

**User stories**
- US-GS-1: As a student, I enter vectors v₁…v_k and get an orthonormal basis for their span, with every projection shown.
- US-GS-2: As a student, if my vectors are linearly dependent, the tool tells me which one is redundant and why, then continues.
- US-GS-3: As a student working in 2D or 3D, I see the projections and subtractions geometrically.

**Inputs**
- k vectors in ℚⁿ, with 1 ≤ k ≤ 5 and 1 ≤ n ≤ 5.
- Entered as **columns** of an n×k grid, with a "vectors as rows" toggle.
- Inner product: the standard dot product.

**Steps** (classical Gram–Schmidt, using unnormalized u's to keep fractions clean)
1. Show the input vectors and state the goal: an orthonormal basis of span{v₁…v_k}.
2. u₁ = v₁. Any zero input vector v_j (first or later) is marked "zero vector, skipped" with no projection steps, and added to the discarded list. The first non-zero vector becomes u₁.
3. For each next vector v_j:
   a. For each previously kept u_i, show a **projection** step: proj_{u_i}(v_j) = (v_j·u_i / u_i·u_i) u_i. Show both dot products and the reduced coefficient.
   b. **Subtraction** step: u_j = v_j − Σ proj.
   c. If u_j = 0: "v_j lies in the span of the previous vectors (linearly dependent), so it adds nothing to the basis and is skipped." Mark it visibly as discarded.
4. **Orthogonal basis summary:** the kept u's, then each one is rescaled to a primitive integer vector by a positive factor (always shown). The step states that scaling does not affect the final basis. All projections in step 3 use the un-rescaled u's. Rescaling happens only after every u is computed.
5. **Normalize:** for each rescaled integer u, compute ‖u‖² (rational), then ‖u‖ in simplified surd form, then e = u / ‖u‖, displayed as a scalar times a vector (for example (1/√6)·(1, 2, −1)) with the denominator rationalised where it helps readability (√6/6).
6. **Verification:** show the Gram matrix QᵀQ = I (entries computed exactly, with the off-diagonal zeros ticked). State dim span = number of vectors kept = rank.
7. **Result card:** orthonormal basis {e₁…e_r}, r = dimension of the span, plus the list of discarded input vectors.

**Visual aid**
- **n = 2 or 3:** an interactive 2D/3D canvas (the 3D view can be rotated) showing:
  - v_j as an arrow,
  - its projection onto each u_i as a dashed arrow,
  - the subtraction animated as the arrow moving to its orthogonal component, with a right-angle marker,
  - normalization animated as each arrow shrinking or growing to the unit circle or sphere.
- **n ≥ 4:** vector-column view with colour-coded components and the same step animations (projection term appearing, subtraction morphing entries, normalization scaling), plus a running table of pairwise dot products showing zeros appearing.

**Edge cases**
- **Linearly dependent vectors:** skipped as in step 3c. The result has fewer vectors than the input.
- **All vectors zero:** the span is {0}. Message: "The span is the zero space; its orthonormal basis is empty."
- **k > n:** allowed. At least k − n vectors will be dependent and skipped. An informational note appears up front.
- Already orthogonal input: projections are 0, and each one is shown with the note "already orthogonal".
- Already orthonormal: the normalization steps show ‖u‖ = 1.
- n = 1: the basis is {(1)} or {(−1)} depending on sign. Edge case is supported.

**Acceptance criteria**
- [ ] GS-AC-01: For all reference inputs, the output vectors are pairwise orthogonal, have unit norm (verified exactly), and span the same space as the input.
- [ ] GS-AC-02: The output e_i match the expected exact surd forms for the reference cases (classical Gram–Schmidt, input order preserved).
- [ ] GS-AC-03: Each projection step shows both dot products and the reduced coefficient.
- [ ] GS-AC-04: A non-zero dependent vector produces u = 0 and is labelled "linearly dependent, skipped". A zero input is labelled "zero vector, skipped" with no projection steps. Both kinds appear in the discarded list, and the output count equals rank.
- [ ] GS-AC-05: The all-zero input gives the empty-basis message with no error.
- [ ] GS-AC-06: Norms are shown as simplified surds (for example √8 → 2√2), computed from the rescaled integer u. No decimals appear anywhere.
- [ ] GS-AC-07: The verification step shows QᵀQ = I.
- [ ] GS-AC-08: For n ∈ {2, 3}, the geometric canvas renders and animates projection, subtraction and normalization. For n ≥ 4 the component view is used.
- [ ] GS-AC-09: The rows/columns input toggle produces the same result for the same vectors.

---

## 6. Common UX requirements

| ID | Requirement |
|---|---|
| UX-01 **Navigation** | Controls: Prev, Next, Play/Pause (auto-advance, speed 0.5×/1×/1.5×/2×), Restart, and a step list (side panel or drawer) for jumping to any step. Each step shows "Step i of N". |
| UX-02 **Keyboard** | ←/→ move between steps, Space plays/pauses, Home/End jump to the first/last step. These shortcuts are disabled while the focus is in an input cell. |
| UX-03 **Matrix input** | An editable grid with +/− row and column controls, constrained to the feature's size limits. Tab/arrow keys move between cells. Paste of whitespace- or comma-separated text is supported. Buttons: "Random (small integers)", "Clear", "Identity". |
| UX-04 **Presets** | At least 3 presets per feature, covering a typical case and the feature's key edge cases (for example singular, non-diagonalizable, irrational eigenvalues, dependent vectors, dimension mismatch). |
| UX-05 **Explanations** | Each step has a title and a 1–3 sentence plain-language explanation. A term is defined on first use (tooltip or inline). |
| UX-06 **Math rendering** | All math is typeset with KaTeX at LaTeX quality: fractions stacked, matrices bracketed, surds proper. |
| UX-07 **Animation** | Transitions between consecutive matrix states take 300–800 ms. The design target is 400–600 ms, and a compound transition lasts at most 900 ms. Steps that change only text need no animation. Under `prefers-reduced-motion`, animations are replaced with an instant change plus highlight. Going back with Prev shows the previous state immediately or reverses the animation. |
| UX-08 **Highlighting** | The entries used by a step and the entries it changes are colour-highlighted **and** marked by a non-colour cue (outline or weight), so they are not distinguishable by colour alone. |
| UX-09 **Responsive** | Works at widths from 360 px to 1920 px. On mobile, the steps panel becomes a drawer, and wide content (for example a 5×5 matrix next to another) stacks vertically or scrolls inside its own container. The page itself never scrolls horizontally. |
| UX-10 **Accessibility** | WCAG 2.2 AA: contrast, full keyboard operation, visible focus, labelled inputs, an ARIA live region announcing each step's explanation, and KaTeX output accessible to screen readers (MathML). |
| UX-11 **Shareable state** | The current feature, input and step are encoded in the URL: inputs and options in the query string, and the step in `#step=N`. A link restores the same view. No backend is needed. |
| UX-12 **Errors** | Validation and math errors (dimension mismatch, unsupported case) appear inline in plain language, with a suggested next action. The app never shows a blank page or an uncaught error. |
| UX-13 **Navigation between features** | A home page lists the 5 features with a one-line description and thumbnail. A persistent nav switches between features. |
| UX-14 **Theme** | Light and dark themes, following the system setting by default. |
| UX-15 **Offline/static** | The site deploys as static files (for example GitHub Pages). All computation runs client-side, and no network requests are made after load. |

**Acceptance criteria (common)**
- [ ] UX-AC-01: Prev/Next/Play/Restart and jump-to-step work on every feature. Prev is disabled on step 1 and Next on the last step.
- [ ] UX-AC-02: The keyboard shortcuts in UX-02 work and do not fire while typing in a cell.
- [ ] UX-AC-03: Invalid cells are flagged with a message and Compute is disabled. Valid fractions and decimals are normalised to reduced fractions.
- [ ] UX-AC-04: Each feature has ≥ 3 presets, and each preset loads and computes without error.
- [ ] UX-AC-05: Every step of every preset has a non-empty title, explanation and rendered math.
- [ ] UX-AC-06: With `prefers-reduced-motion: reduce`, no transition animation runs.
- [ ] UX-AC-07: At 360 px width, every feature with a 5×5 (or 4×4 for Jordan) input is usable without page-level horizontal scroll.
- [ ] UX-AC-08: An automated accessibility scan (axe; tags wcag2a, wcag2aa, wcag21a, wcag21aa, wcag22aa) reports zero serious or critical violations on every feature page.
- [ ] UX-AC-09: Reloading a copied URL restores the same feature, input and step.
- [ ] UX-AC-10: No floating-point decimals are rendered in any step of any preset or reference case.
- [ ] UX-AC-11: Computation for the largest supported input completes in < 300 ms in a Node unit benchmark (best of 3 runs).
- [ ] UX-AC-12: The built site runs with no backend, and no runtime network requests are made after the initial load.

## 7. QA reference cases (minimum set)

QA owns the full list. The minimum set must include:

- **DET:**
  - I₃,
  - [[2,1],[1,3]] → 5,
  - a 3×3 matrix needing a row swap,
  - a singular 3×3 matrix (dependent rows) → 0,
  - a 4×4 matrix with fractions,
  - a 5×5 integer matrix,
  - a 1×1 matrix.
- **MUL:**
  - 2×3 · 3×2,
  - 1×3 · 3×1,
  - 3×1 · 1×3,
  - 3×2 · 3×2 (mismatch, where B·A is not defined either),
  - 2×3 · 2×2 (mismatch, where B·A is defined),
  - multiplication with fraction entries.
- **CP:**
  - [[2,1],[1,2]] → (λ−1)(λ−3),
  - [[0,−1],[1,0]] → λ²+1, roots ±i,
  - [[1,1],[1,0]] → roots (1±√5)/2,
  - a 3×3 matrix with a repeated root,
  - a 4×4 triangular matrix,
  - a 5×5 matrix.
- **JF:**
  - diagonalizable 2×2 and 3×3 matrices with distinct eigenvalues,
  - diagonalizable with a repeated eigenvalue ([[2,0,0],[0,2,0],[0,0,3]]-like but not diagonal),
  - [[1,1],[0,1]] (one 2-block),
  - a 3×3 matrix with a single 3-block,
  - a 4×4 matrix with blocks 2+1+1 or 2+2 for the same eigenvalue,
  - the rotation matrix [[0,−1],[1,0]] (unsupported message, diagonalizable over ℂ).
- **GS:**
  - (1,1,0),(1,0,1),(0,1,1),
  - a 2D pair,
  - a dependent set in ℚ³,
  - k > n,
  - all-zero input,
  - already-orthogonal input,
  - 5 vectors in ℚ⁵.

## 8. Out of scope (v1)

- Any backend, user accounts, saving to a server, analytics.
- Complex-number or symbolic (variable) **input**. Floating-point or approximate numeric mode.
- Matrices larger than 5×5 (4×4 for Jordan). Non-square characteristic polynomial or Jordan (impossible by definition).
- Jordan form when eigenvalues are irrational or complex (this case gets an informative message only). Real Jordan form or rational canonical form.
- Root-finding for irreducible polynomial factors of degree ≥ 3.
- Other algorithms and operations: LU/QR/SVD decomposition, inverse as a standalone feature, solving linear systems, rank/null-space as a standalone feature, modified Gram–Schmidt, non-standard inner products.
- Exporting to PDF/LaTeX, printing layouts, internationalisation (English only in v1).
- Step-by-step for the computation of P⁻¹ in F4. It is shown as a result only.

## 9. Traceability

| Brief requirement (`Instructions.md`) | Feature | Acceptance criteria |
|---|---|---|
| 1) Characteristic polynomial | F3 | CP-AC-01 … CP-AC-08 |
| 2) Jordanizing / diagonalization | F4 | JF-AC-01 … JF-AC-10 |
| 3) Determinant | F1 | DET-AC-01 … DET-AC-10 |
| 4) Matrix multiplication | F2 | MUL-AC-01 … MUL-AC-08 |
| 5) Orthonormal basis for a vector space | F5 | GS-AC-01 … GS-AC-09 |
| "Each process easily understandable" | All | UX-AC-01, UX-AC-05, UX-AC-10, DET-AC-09, MUL-AC-05, CP-AC-03, JF-AC-10, GS-AC-03 |
| "Visual aid … transfer between matrices" | All | UX-AC-06, DET-AC-09, MUL-AC-05, GS-AC-08, (F1–F5 *Visual aid* sections) |
| "Each step of the determinant shown" | F1, F3 | DET-AC-02, DET-AC-03, DET-AC-06, CP-AC-02 |
| "High quality website" | Common | UX-AC-02, UX-AC-03, UX-AC-04, UX-AC-07, UX-AC-08, UX-AC-09, UX-AC-11, UX-AC-12 |
