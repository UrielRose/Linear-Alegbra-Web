# Test plan: WP-1 Matrix multiplication

| | |
|---|---|
| Feature | PRD F2 Matrix multiplication (`/multiply.html`, `src/features/multiply/`) |
| Branch | `feature/matrix-multiplication` |
| Requirements | MUL-AC-01 … MUL-AC-08, UX-AC-01 … UX-AC-11, DESIGN §3.1 and §9, ARCHITECTURE §9 WP-1 |
| QA tests | `src/features/multiply/qa.test.ts` (QA-U-*), `tests/e2e/multiply.qa.spec.ts` (QA-E-*) |
| Developer tests (also run) | `src/features/multiply/algorithm.test.ts`, `tests/e2e/multiply.spec.ts` |
| Verdict | **PASS WITH ISSUES**: all ACs pass; 2 low-severity defects were found and fixed in the feature folder; 2 observations are open (see the end of this plan) |

## Approach

- **Independent oracle.** The unit tests compute expected products with a naive BigInt rational
  implementation that lives in the test file. It does not use `src/core`. Its own parser covers
  integers, `a/b` (including negative denominators) and finite decimals. Random inputs come from a
  seeded PRNG, so a failure can be reproduced.
- **Hand-verified values.** Every expected value in the tables below was worked out by hand. The
  arithmetic is shown.
- **System tests** run on both Playwright projects: Desktop Chrome and 360 × 740.

## Hand-verified reference cases (PRD §7)

| Case | A | B | Expected C (hand-computed) |
|---|---|---|---|
| R1 2×3·3×2 | [[1,2,3],[4,5,6]] | [[1,2],[0,1],[2,−1]] | c11 = 1+0+6 = 7, c12 = 2+2−3 = 1, c21 = 4+0+12 = 16, c22 = 8+5−6 = 7 → [[7,1],[16,7]] |
| R2 1×3·3×1 | [[1,−2,3]] | [[4],[0],[−1]] | 4+0−3 = 1 → [[1]] |
| R3 3×1·1×3 | [[1],[2],[−1]] | [[3,0,1/2]] | [[3,0,1/2],[6,0,1],[−3,0,−1/2]] |
| R4 3×2·3×2 | [[1,2],[3,4],[5,6]] | [[1,0],[0,1],[1,1]] | mismatch 2 ≠ 3; B·A is 3×2·3×2, also undefined → no "Try B·A" |
| R5 2×3·2×2 | [[1,2,3],[4,5,6]] | [[1,0],[2,1]] | mismatch 3 ≠ 2; B·A is defined (p = m = 2): [[1,2,3],[6,9,12]] |
| R6 fractions | [[1/2,2/3],[3/4,−1]] | [[2,1/3],[−3/2,6/5]] | c11 = 1−1 = 0, c12 = 1/6+4/5 = 29/30, c21 = 3/2+3/2 = 3, c22 = 1/4−6/5 = −19/20 |
| R7 2×2 preset | [[1,2],[3,4]] | [[5,6],[7,8]] | [[19,22],[43,50]] |
| R8 rotation·scale | [[0,−1],[1,0]] | [[2,0],[0,3]] | [[0,−3],[2,0]] |
| R9 decimals | [[0.5,−0.25]] | [[2/4],[4]] | 1/4 − 1 = −3/4 |
| R10 negative denominator | [[3/−4]] | [[−8/3]] | 2 |
| R11 zero | [[0,0],[0,0]] | [[7,−1/3],[2,5]] | zero 2×2 |

## Unit tests (Vitest): `src/features/multiply/qa.test.ts`

| ID | ACs | Input | Expected | Result |
|---|---|---|---|---|
| QA-U-01 | MUL-AC-01, MUL-AC-08 | 300 random pairs, sizes 1–5, a mix of integers, fractions (some with negative denominators), decimals and zeros; every mode | Final C equals the naive BigInt product, reduced, with U+2212 minus | Pass |
| QA-U-02 | MUL-AC-01, MUL-AC-07, MUL-AC-08 | R1–R3 and R5–R11 (R5 swapped); every mode | The hand-computed C | Pass |
| QA-U-03 | MUL-AC-02, MUL-AC-03 | All 625 combinations of (m, n, q, p) in 1..5 | If n = q: `{ok, m, n, p}`, first-step C is m×p, TeX ends with `m \times p`. If n ≠ q: one step, no C, the exact error text with both numbers and correct plurals, `reverseDefined ⇔ p = m` | Pass |
| QA-U-04 | MUL-AC-04, MUL-AC-05 | Random 1×1·1×1, 1×4·4×1, 4×1·1×3, 2×3·3×4, 3×3·3×3, 5×2·2×5, per-entry mode | m·p + 2 steps. Titles are in row-major order. **Only** row i of A and column j of B have any role. C holds the naive values up to (i, j) and `?` after it. The formula has n `\cdot` terms and ends with the naive value. Narration speaks all n products. Title ≤ 48 chars | Pass |
| QA-U-05 | MUL-AC-04, MUL-AC-05 | Same sizes, "Show each product" | m·p·(n+1) + 2 steps. Product step k marks only a_ik and b_kj as operands, with badge k+1 on both. The product value and the running sum match the naive values. c_ij stays `?` until its entry step | Pass |
| QA-U-06 | MUL-AC-06 | Same sizes, per-row mode | m + 2 steps. Row step i highlights row i of A, fills rows ≤ i of C with the naive values, and has p aligned lines | Pass |
| QA-U-07 | UX-AC-05, UX-AC-10 | 60 random decimal-heavy inputs × 3 modes | `validateSteps` returns `[]` | Pass |
| QA-U-08 | DESIGN §2.1 key contract | 2×2·2×2, detail mode | Every cell key is `X:i:j` in every step | Pass |
| QA-U-09 | UX-AC-11 | 5×5·5×5 with 6-digit numerators and denominators, all products | < 300 ms, and C equals the naive product | Pass |
| QA-U-10 | UX-AC-04 | Every preset | Parses; valid steps; matching sizes give the naive product; mismatches give one step | Pass |
| QA-U-11 | D-1 fix | Every preset | `options.showProducts === 'true'` (all presets are ≤ 3×3) | Pass |

## System tests (Playwright): `tests/e2e/multiply.qa.spec.ts`

| ID | ACs | Input / actions | Expected | Result |
|---|---|---|---|---|
| QA-E-01 | UX-AC-01 | R7 per entry, no products: Next / Prev / Last / First, timeline slider → → | Step 1 of 6. Prev is disabled at step 1 and Next at step 6. Final C = 19, 22, 43, 50. The slider reaches step 3 "Entry (1, 2)" | Pass |
| QA-E-02 | UX-AC-02 | R7 with products (14 steps): ←, →, Home, End, Shift+→ ×2; arrows, Home, End and Space typed in cell A(1,1); Space ×2 | The keys navigate. Shift+→ jumps to the group starts at steps 2 and 8. Nothing moves while typing in a cell. Space plays (Pause shown, counter advances), then pauses | Pass |
| QA-E-03 | MUL-AC-05 | R1 per entry: step through all 4 entries | Exactly 3 current cells in A (row i) and 3 in B (column j). One result cell with the hand value (7, 1, 16, 7). The c12 formula lists the products, then `2 + 2 + (−3)` | Pass |
| QA-E-04 | MUL-AC-03 | R7, then A columns + → Visualize; B columns + → Visualize; B columns − → Visualize → Try B·A | Error text "A has 3 columns but B has 2 rows.", no C table, Try B·A visible. With B 2×3: "not defined either" and no button. After the swap, the result is 2×3 = [[23,34,0],[31,46,0]] and the button is hidden. No console errors | Pass |
| QA-E-05 | MUL-AC-03 | R5 link, then A columns − → Visualize | Normal "Check the sizes" step; Try B·A removed | Pass |
| QA-E-06 | UX-AC-09 | Edit A(1,1) = 1/2 and A(2,2) = 0.25 (→ 1/4), per-row mode, go to step 3, open the copied URL in a new page | Step 3 of 4 "Row 2 of C"; the select is "row"; the cells keep their values; C = 33/2, 19, 67/4, 20 | Pass |
| QA-E-07 | UX-AC-03, MUL-AC-08 | B(1,2) = "abc" → Visualize; then 6/8; A(1,1) = −0.5 | The cell is invalid, focused and has a message; 6/8 → 3/4; C = 23/2, 125/8, 43, 137/4 | Pass |
| QA-E-08 | UX-AC-10 | A = [[0.5,−1.25],[2,0.1]], B = [[0.2,3],[4,0.75]], every step | No decimal number in the stage or the explanation panel on any step | Pass |
| QA-E-09 | UX-AC-06 | Context with reduced motion, 3 × Next; then the in-app `M` toggle | 0 transform animations and none longer than 120 ms; `data-motion="reduced"` and 0 transforms | Pass |
| QA-E-10 | UX-AC-07 | 360 px, 5×5·5×5 with fractions, 3 modes, Home / → / → / End | No page-level horizontal scroll on any sampled step; A, B and C stacked top to bottom; B(5,5) editable | Pass |
| QA-E-11 | DESIGN §3.1 | 1280 px, R1 | B is above C and A is left of C. Row i of A is level with row i of C (< 4 px); column j of B lines up with column j of C | Pass |
| QA-E-12 | DESIGN §3.1 (D-1) | Grow A to 4 rows (option turns off), then load the "2×2 · 2×2" preset | "Show each product" is on again; 14 steps | Failed before the fix, passes after it |
| QA-E-13 | DESIGN §3.1 (D-2) | Hand-written link 4×4·4×4 without `showProducts` | Size default (off): 18 steps | Failed before the fix (82 steps), passes after it |
| QA-E-14 | UX-10 narration | R6, step 3 | The live region says "1 over 2 times 1 over 3 plus 2 over 3 times 6 over 5, which equals 29 over 30" and contains no TeX | Pass |

Also run: the existing `a11y.spec.ts` (UX-AC-08, axe, light and dark), `smoke.spec.ts` (UX-AC-12, no foreign
requests) and the developer's `multiply.spec.ts`. All pass.

## AC coverage summary

| AC | Covered by | Status |
|---|---|---|
| MUL-AC-01 | QA-U-01, QA-U-02, QA-E-01 | Pass |
| MUL-AC-02 | QA-U-03, QA-E-04 | Pass |
| MUL-AC-03 | QA-U-03, QA-E-04, QA-E-05 | Pass |
| MUL-AC-04 | QA-U-04, QA-U-05, QA-E-02 | Pass |
| MUL-AC-05 | QA-U-04, QA-U-05, QA-E-03 | Pass |
| MUL-AC-06 | QA-U-06, QA-E-06 | Pass |
| MUL-AC-07 | QA-U-02 (R2, R3), QA-U-04 (1×4·4×1, 4×1·1×3) | Pass |
| MUL-AC-08 | QA-U-01, QA-U-02, QA-E-07 | Pass |
| UX-AC-01, 02 | QA-E-01, QA-E-02 | Pass |
| UX-AC-03 | QA-E-07 | Pass |
| UX-AC-04, 05 | QA-U-07, QA-U-10, developer e2e | Pass |
| UX-AC-06 | QA-E-09 | Pass |
| UX-AC-07 | QA-E-10 | Pass |
| UX-AC-08 | a11y.spec.ts | Pass |
| UX-AC-09 | QA-E-06 | Pass |
| UX-AC-10 | QA-U-07, QA-E-08 | Pass |
| UX-AC-11 | QA-U-09 | Pass |

## Defects

| ID | Severity | Description | Status |
|---|---|---|---|
| D-1 | Low | "Show each product" is switched off automatically when an input grows past 3×3 (`onResize`). Loading a preset does not resize through `onResize`, because `MatrixInput.setValues` does not call it. So after a 4×4 or 5×5 input, the 2×2 preset showed no product steps, against DESIGN §3.1 ("default ON for ≤3×3"). | **Fixed** in `presets.ts`: each preset now carries `options.showProducts` from `defaultShowProducts(...)`. The shell applies preset options before it computes. Covered by QA-E-12 and QA-U-11. |
| D-2 | Low | A hand-written or shortened link with 4×4 or 5×5 inputs and no `showProducts` parameter used the checkbox default `true`, giving 82 or 152 steps instead of the size default. | **Fixed** in `page.ts` `setup`: when the query has A and B but no `showProducts`, the size-based default is set before the shell reads the URL. Covered by QA-E-13. |

## Observations (not fixed; for the Tech Lead)

- **O-1 (Low, foundation).** `MatrixInput.setValues` does not fire `onResize`, although it can change the size. D-1 works around this in the feature. A shell-level fix belongs in a `foundation/*` PR.
- **O-2 (Info, test infra).** `playwright.config.ts` uses a fixed port 4173 with `reuseExistingServer: !CI`. When several worktrees run e2e at the same time, a local run can attach to **another worktree's** preview server, or lose it halfway through the run (seen during this QA run as `ERR_CONNECTION_REFUSED`). The gate was therefore run with `CI=1`, which builds and serves this worktree. Suggestion: take the port from an environment variable.
- **O-3 (Info).** After a mismatch, the "Try B·A" button stays visible while the inputs are being edited (stale overlay) until the next Visualize. Clicking it swaps the current inputs, which is reasonable.

## Gate run (2026-12-01)

`npm run lint && npm run typecheck && npm test && npm run build && CI=1 npm run test:e2e`: lint and
typecheck are clean; 214/214 unit tests and 114/114 e2e tests (both projects) pass. No `test.fixme`.
