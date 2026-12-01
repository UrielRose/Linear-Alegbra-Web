# Test plan: WP-2 Determinant

QA verification of `feature/determinant` before the Tech Lead's Merge Request review.

- **Scope:** PRD F1 (DET-AC-01 … DET-AC-10), the common ACs that apply to this page (UX-AC-01/02/03/04/05/06/07/09/10/11), DESIGN §3.2 and the design acceptance checklist (§9), ARCHITECTURE §7 and §9 WP-2.
- **Code under test:** `src/features/determinant/` (`algorithm.ts`, `page.ts`, `presets.ts`), with the shared `src/core/cofactor.ts` and `src/steps/cofactor-steps.ts`.
- **Expected values** come from sources that do not use the app code:
  - the QA reference fixtures `DET-R01 … DET-R14`. They are on branch `qa/test-plan` in `tests/fixtures/reference-cases.ts`, and were verified by hand and with Python `fractions`. They are copied into `qa.test.ts` because that branch is not merged yet.
  - a **Leibniz (permutation-sum) oracle** written in `qa.test.ts`. It uses Fraction arithmetic only, not `src/core/matrix.determinant` or `cofactor`. The oracle is checked against every fixture value first.
  - re-deriving each displayed row operation from the matrix shown in the previous step.
- **New tests:**
  - `src/features/determinant/qa.test.ts`: Vitest, 22 tests.
  - `tests/e2e/determinant.qa.spec.ts`: Playwright, 14 tests × 2 projects (Desktop Chrome and 360 × 740).
- **Environment:** Node 26, Chromium (Playwright 1.65). E2E runs as `CI=1 npm run test:e2e` so that this worktree's own build is served on port 4173.

## Reference cases (expected values, independently verified)

| ID | A | det | Verdict | Row reduction (no scaling) | Cofactor auto line |
|---|---|---|---|---|---|
| DET-R01 | I₃ | 1 | invertible | no ops, s = 0 | (row 1) |
| DET-R02 | [[2,1],[1,3]] | 5 | invertible | 2×2 formula: 2·3 − 1·1 | n/a |
| DET-R03 | [[0,2,1],[1,1,0],[2,0,3]] | −8 | invertible | R1↔R2; R3−2R1; R3−(−1)R2; U diag 1,2,4; (−1)¹·8 | |
| DET-R04 | [[1,2,3],[4,5,6],[7,8,9]] | 0 | singular | R2−4R1; R3−7R1; R3−2R2; no pivot in col 3 | |
| DET-R05 | [[1/2,1,0,2],[1,1/3,1,0],[0,2,1/4,1],[3,0,1,−1]] | 157/24 | invertible | multipliers 2, 6, −6/5, 18/5, −52/29; U diag 1/2, −5/3, 29/20, −157/29 | |
| DET-R06 | 5×5 integer (see fixture) | 112 | invertible | 9 eliminations: 1/2, 2, −1, 6, 6, 2, 13/11, 1/11, −41/61; no swaps | cofactor unavailable |
| DET-R07 | [[−7]] | −7 | invertible | single step | |
| DET-R08 | [[1,2,3],[0,0,0],[4,5,6]] | 0 | singular | R3−4R1; R2↔R3; no pivot in col 3 | |
| DET-R09 | 0₃ | 0 | singular | no pivot in col 1 | |
| DET-R10 | [[1/2,1/3],[1/4,1/5]] | 1/60 | invertible | 1/10 − 1/12 | |
| DET-R11 | [[1,0,2,0],[0,3,0,0],[4,0,5,6],[0,0,7,8]] | −198 | invertible | R3−4R1; R4−(−7/3)R3 | row 2 |
| DET-R12 | [[1,2,3],[0,4,5],[0,6,7]] | −2 | invertible | R3−(3/2)R2 | column 1 |
| DET-R13 | [[1,2,3],[0,4,5],[0,0,6]] | 24 | invertible | no ops | row 3 (rows beat columns, TEST_PLAN A-1) |
| DET-R14 | [[0.5,2],[1.25,3]] → [[1/2,2],[5/4,3]] | −1 | invertible | 2×2 formula | |

The developer's presets `fractions4` (last entry −1/2, det 95/16) and `five` (det −204) are different matrices from R05 and R06. The Leibniz oracle confirms both values (TC-DET-26).

## Test cases

Result legend: **PASS**, **FAIL** (defect ID), **FIXME** (`test.fixme`), **MANUAL**.

### Unit tests (`src/features/determinant/qa.test.ts`)

| TC | ACs | Type | Input | Expected (independent) | Result |
|---|---|---|---|---|---|
| TC-DET-00 | (oracle) | unit | DET-R01…R14 | The Leibniz oracle equals every fixture det | PASS |
| TC-DET-01/02 | DET-AC-01, DET-AC-08, DET-AC-04 | unit | DET-R01…R14; both methods for n ≤ 4, row only for R06 | Result card `\det A = <fixture>`. The verdict word ("invertible"/"singular") is in the explanation and in the result callout | PASS |
| TC-DET-25 | DET-AC-01, DET-AC-08 | unit (property) | 400 random exact-fraction matrices, 1×1–5×5, numerators −6…6, denominators 1…5, ~30 % zeros (includes singular cases) | Row reduction = cofactor (n ≤ 4) = `eliminate().det` = Leibniz | PASS |
| TC-DET-26 | DET-AC-01, UX-AC-04 | unit | every preset | Result = Leibniz on both methods (row only for 5×5) | PASS |
| TC-DET-03…08 | DET-AC-02, DET-AC-03, DET-AC-04 | unit | DET-R01…R14 | `eliminate` gives exactly the fixture op list (swaps and add-multiples, never scale), swap count, 1-based missing-pivot column and U | PASS |
| TC-DET-04 | DET-AC-02 | unit | fixtures with n ≥ 3 | Number of swap steps = fixture `swaps`. Every swap step has `\times(-1)` in its TeX and "changes the sign" in its narration | PASS |
| TC-DET-05/06 | DET-AC-03 | unit | DET-R05, DET-R06 | Displayed multipliers in order: R05 = 2, 6, −6/5, 18/5, −52/29; R06 = 1/2, 2, −1, 6, 6, 2, 13/11, 1/11, −41/61 | PASS |
| TC-DET-27 | DET-AC-02, DET-AC-03 | unit (property) | fixtures n ≥ 3 + 120 random 3×3–5×5 fraction matrices | Every "Clear row k" step: multiplier = prev[k][j]/prev[j][j] in lowest terms; new row k = prev row k − m·prev row j; other rows unchanged; entry becomes 0. Every swap step: the pivot position was 0, the rows are exchanged, and there is one ×(−1) chip per swap so far. Pivot and no-pivot steps do not change the matrix. Triangular step: `(-1)^{s}` with s = swaps shown, strictly lower part = 0. No step mentions scaling | PASS |
| TC-DET-28 | DET-AC-02 | unit | all 3! + 4! + 5! = 150 permutation matrices | det = sgn σ; (−1)^(number of swap steps) = sgn σ; the formula shows `(-1)^{s}` | PASS |
| TC-DET-29 | DET-AC-04, DET-AC-08 | unit (property) | 150 random 3×3–5×5 matrices with a dependent row (r = α·s + t) | det 0 and "singular". A "No pivot in column j: singular" step exists, and its displayed column j is 0 from row j down. Cofactor also gives 0 (n ≤ 4) | PASS |
| TC-DET-09 | DET-AC-05 | unit | DET-R11, R12, R13 | Auto line = row 2, column 1, row 3 | PASS |
| TC-DET-30 | DET-AC-05 | unit (property) | 200 random sparse 3×3/4×4 | Auto line = independent rule: most zeros; any row beats any column; lowest index | PASS |
| TC-DET-10 | DET-AC-05, DET-AC-08 | unit | DET-R11 + 20 random 3×3/4×4, every override r1…rn, c1…cn | The "Expand along …" step follows the override and says "You chose". det = Leibniz. Top-level skipped terms = zeros on the chosen line | PASS |
| TC-DET-11 | DET-AC-06 | unit | DET-R11 | Top-level skipped terms are exactly 21, 23, 24. Term 22 has a `+` sign chip. Value `+3·(−66) = −198` | PASS |
| TC-DET-12 | DET-AC-06 | unit (property) | fixtures 3×3/4×4 + 40 random | Every term step (top level and nested minors, >200 terms checked): sign chip and `(-1)^{i+j}` match the parity of i + j. Skipped terms use the same sign | PASS |
| TC-DET-13 | DET-AC-07 | unit | 5 random 5×5, line auto/r1/c5 | `ok: false`; the message names 4×4 and 120 terms; the detail suggests Row reduction; row reduction succeeds | PASS |
| TC-DET-14 | DET-AC-10 | unit | DET-R02, R10, R14, both methods | The "2×2 determinant: ad − bc" step ends `= 5`, `= \frac{1}{60}`, `= -1`. Cells are tagged a, b, c, d and all highlighted | PASS |
| TC-DET-15 | DET-AC-01 (edge) | unit | [[−7]], [[0]], [[3/4]], both methods | Exactly 1 final step with the value. The verdict is singular for 0 | PASS |
| TC-DET-16 | DET-AC-09, UX-AC-05, UX-AC-10 | unit (property) | 60 random 1×1–5×5, both methods | `validateSteps` = [] (non-empty title, narration and TeX, no decimals, unique keys). Every step has an explanation. Every non-final step after the intro highlights ≥ 1 cell, except "Add the terms" (DET-D-01) | PASS (with D-01 excluded) |
| TC-DET-19 | UX-AC-11 | unit | dense 5×5 fractions (row), dense 4×4 fractions (cofactor) | < 300 ms each | PASS |
| TC-DET-31 | DET-AC-05 | unit | `parseLineOption` / `formatLineOption` | Round-trip for auto, r1, r5, c1, c5. `''`, r0, r6, x1, row1 and c10 fall back to auto. `' R2 '` parses to row 2 | PASS |
| TC-DET-20 | PRD §4 | unit | DET-R05 (cofactor), DET-R06 (row) | Identical `JSON.stringify(steps)` across runs | PASS |

### System tests (`tests/e2e/determinant.qa.spec.ts`, Desktop and 360 px)

| TC | ACs | Type | Input | Expected | Result |
|---|---|---|---|---|---|
| TC-DET-QA-01 | DET-AC-01, DET-AC-08 | e2e | URLs for R03 (both), R05 (both), R06, R09 (both), R10 | Last step title `det A = −8 / 157/24 / 112 / 0 / 1/60 (verdict)`, final styling, no console errors | PASS |
| TC-DET-QA-02 | UX-AC-01 | e2e | R03 row | Prev is aria-disabled on step 1. Next and Last are aria-disabled on step N. First returns to step 1 | PASS |
| TC-DET-QA-03 | UX-AC-02 | e2e | R03 row | → goes to step 2 ("Swap rows 1 and 2"); End, ←, Home work. With focus in a cell, →/End/Home do not change the step | PASS |
| TC-DET-QA-04 | DET-AC-02, DET-AC-09 | e2e | R03 row | Step 2: stage row 1 reads 1, 1, 0 and row 2 reads 0, 2, 1. One ×(−1) chip. "changes the sign". The triangular step narrates "With 1 swap … power 1", and row 3 = 0, 0, 4 | PASS |
| TC-DET-QA-05 | DET-AC-04, DET-AC-02 | e2e | R08 | Step titles in order: Start, Pivot col 1, Clear row 3 col 1, Swap rows 2 and 3, No pivot in column 3: singular, det A = 0 (singular); warning callout "Singular" | PASS |
| TC-DET-QA-06 | DET-AC-05 | e2e | R11 cofactor | Auto: "Expand along row 2", So far −198. Override column 3 then Visualize: URL `line=c3`, "Expand along column 3", "You chose column 3", still −198 | PASS |
| TC-DET-QA-07 | DET-AC-06 | e2e | R11 cofactor | Sign-pattern overlay. "Term 21: zero, skipped". "Term 22: minor M22" with a + chip, then a nested "Expand along …" | PASS |
| TC-DET-QA-08 | DET-AC-07 | e2e | R06 via URL | Row: size + is disabled at 5, det 112. Cofactor tab: note with "120 terms", 5×5 cells gone, + disabled at 4, no error callout. Back to Row: note hidden, + enabled, 5×5 reachable. No console errors | PASS |
| TC-DET-QA-09 | UX-AC-09 | e2e | `?A=0,2,1;1,1,0;2,0,3&method=cofactor&line=c1#step=3` | Step 3, Cofactor tab selected, line select = c1, matrix restored, step 2 = "Expand along column 1". Navigating to step 4 then opening the URL in a new page gives the same step and title | PASS |
| TC-DET-QA-10 | UX-AC-03, DET-AC-01 | e2e | R14 typed as 0.5, 2, 1.25, 3 | Cells normalise to 1/2 and 5/4; det −1. `1/0` is flagged aria-invalid and Visualize focuses it | PASS |
| TC-DET-QA-11 | DET-AC-09 | e2e | R03, Next | `document.getAnimations()` is non-empty during the swap transition | PASS |
| TC-DET-QA-12 | UX-AC-06 | e2e | R11 cofactor with `reducedMotion: 'reduce'`, steps 2–12 | No stage animation with a transform or a duration > 120 ms | PASS (see O-2) |
| TC-DET-QA-13 | UX-AC-07 | e2e | 360 × 740: R06 row (every 3rd step) and R11 cofactor `#step=6` | `scrollWidth − clientWidth ≤ 0` | PASS |
| TC-DET-QA-14 | DET-AC-07 | e2e | 5×5 link with `method=cofactor` | Cofactor tab, limit note, input trimmed to 4×4 with a "trimmed" callout, steps computed, no console errors (see DET-D-02) | PASS |

### Covered by the developer's tests, re-run unchanged

- `algorithm.test.ts`: 37 tests.
- `determinant.spec.ts`: 11 tests × 2. Covers every preset on both tabs (UX-AC-04), DET-AC-10 tags, and axe through `a11y.spec.ts` (UX-AC-08).

### Manual checks (DESIGN §9, TC-DET-24)

| Check | Result |
|---|---|
| Swap rows physically exchange (FLIP); the eliminated entry animates to 0; the target row value-slides | MANUAL. Automated evidence: QA-04 and QA-11 (row order changes, animations run) |
| Cofactor: struck row and column, minor slides out of A, So-far panel updates | MANUAL. The So-far panel is verified in QA-06 |
| Light/dark contrast, grayscale roles | Not re-run by QA. axe passes in `a11y.spec.ts` (light and dark) |

## Bugs fixed by QA

None. No small, clear-cut bug was found in `src/features/determinant/`.

## Defects

| ID | Severity | Area | Description | Status |
|---|---|---|---|---|
| DET-D-01 | S4 Low | shared `src/steps/cofactor-steps.ts` (foundation) | The cofactor "Add the terms" summary step shows the matrix with no highlighted cell. DET-AC-09 asks for "highlighted entries" on every step. The value is in the So-far box. The "Start with A" intro step has no highlight either (it shows the untouched input). The developer's test excludes both. Suggestion: highlight the expansion line as `result` in "Add the terms". | Open (owner: Tech Lead / foundation). Not a feature-folder fix |
| DET-D-02 | S4 Low | `page.ts` | On the Cofactor tab, a 5×5 matrix is trimmed to 4×4 and the trim is not undone: switching back to Row reduction gives a 4×4 with row/col 5 lost (growing it again fills zeros). A shared 5×5 link with `method=cofactor` computes the top-left 4×4 block. The info callout explains this, so the behaviour is visible, not silent. Suggestion: keep the 5×5 values and show the note without computing, or restore them when going back to row reduction. | Open, product decision |
| DET-D-03 | S5 Trivial | `presets.ts` | The preset is labelled "3×3 with a zero-friendly column"; DESIGN §5.5 names it "3×3 with a zero row-friendly column". The DESIGN wording is itself unclear. | Open (PM/Design to confirm wording) |

No S1/S2/S3 defects. Every mathematical result matched the independent oracle and the fixtures.

### Observations (not defects of this package)

- **O-1:** The DESIGN §3.2 expansion tree (`.expansion-tree`) is not implemented. ARCHITECTURE WP-2 marks it as optional, and the minors appear as stage matrices with nested timeline groups.
- **O-2 (foundation CSS):** Under `prefers-reduced-motion`, buttons still have a 200 ms hover background-colour transition. It is a colour change, not motion, so it does not violate UX-AC-06. TC-DET-QA-12 therefore checks stage animations only.
- **O-3 (foundation):** UX-AC-03 says "Compute is disabled". The shared page keeps Visualize enabled and moves focus to the first invalid cell instead, which is also checked in `step-viewer.spec.ts`. The behaviour is the same on all pages.
- **O-4:** `smoke.spec.ts` "shows hero, five feature cards and working nav" fails on both projects (`$`-anchored URL regex). This is known, and the Tech Lead is fixing it in foundation.
- **O-5:** Run e2e with `CI=1`. Without it, Playwright reuses whatever server is on port 4173, which may be another worktree's build.

## Gate results

| Gate | Result |
|---|---|
| `npm run lint` | PASS |
| `npm run typecheck` | PASS |
| `npm test` | PASS: 215 tests in 14 files (22 new QA tests) |
| `npm run build` | PASS |
| `CI=1 npm run test:e2e` | 114 passed, 2 failed (the known smoke failures, O-4). All 28 new QA runs and all 22 determinant spec runs pass |

## Verdict

**PASS WITH ISSUES.** DET-AC-01 … DET-AC-10 and the applicable UX-ACs are met. There are two Low defects and one Trivial defect, none of which blocks the merge. DET-AC-09 is fully met once DET-D-01 is fixed in foundation.
