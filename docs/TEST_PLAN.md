# Test Plan: Linear Algebra Visualized

| | |
|---|---|
| Owner | QA |
| Status | v1.0, Phase 1 (written before the feature branches land) |
| Inputs | `docs/PRD.md` (ACs, §7 reference cases), `docs/DESIGN.md` (§9 design checklist), `docs/ARCHITECTURE.md` (§7 testing strategy, §9 work packages) |
| Reference data | `tests/fixtures/reference-cases.ts` (typed, exact), self-checked by `tests/fixtures/reference-cases.test.ts` |

This plan says **what** is tested for each feature PR, **with which inputs and exact expected
results**, and **when a PR is good enough to merge**. ARCHITECTURE §7 sets the minimum gates. This plan is
the full list QA verifies each feature branch against.

---

## 1. Strategy

### 1.1 Test levels

| Level | Tool | Where | What it proves |
|---|---|---|---|
| **Unit** | Vitest (node; jsdom for UI) | `src/features/<id>/algorithm.test.ts` | Correct exact results and correct intermediate steps for every reference case; step structure (`validateSteps`); step counts and ordering; determinism; performance budget. This is the main correctness net. |
| **System / e2e** | Playwright (Chromium) | `tests/e2e/<id>.spec.ts` | The real page: presets, Visualize, viewer controls, keyboard, URL round-trip, feature-specific visuals (highlights, "Try B·A", CTAs), 360 px layout, no console errors, no foreign requests. |
| **A11y** | `@axe-core/playwright` | `tests/e2e/a11y.spec.ts` (+ per-feature mid-step scans) | Zero serious or critical violations (wcag2a/2aa/21a/21aa), light and dark. |
| **Manual** | Checklist (§8) | PR review | Animation quality and timing, screen-reader wording, contrast, grayscale, geometric canvases. These cannot be fully automated. |

### 1.2 Test oracle

- Expected values come from `tests/fixtures/reference-cases.ts`. Every number there was
  computed **independently of the app code**: Leibniz-formula determinants and characteristic
  polynomials, and separate RREF, null-space, Jordan-chain and Gram–Schmidt code, all in exact
  rational arithmetic (Python `fractions`). The key values were also re-done by hand (§1.4).
- `tests/fixtures/reference-cases.test.ts` cross-checks every fixture against `src/core`
  (79 tests). Two independent implementations agree, so a feature test that fails against a
  fixture points to a bug in the feature, not in the fixture.
- Feature tests **import** the fixtures (`import { DET_CASES, referenceCase } from '../../../tests/fixtures/reference-cases'`)
  instead of copying numbers.

### 1.3 Conventions for test code

- Every test that covers an AC names the AC ID in its title (ARCHITECTURE §7.3), for example
  `it('DET-AC-03: elimination multipliers are reduced fractions (DET-R05)')`.
- Test case IDs in this plan are `TC-<FEATURE>-nn`. Reference inputs are `<FEATURE>-Rnn`.
- `expect(validateSteps(steps)).toEqual([])` runs for **every preset and every reference case**
  (covers UX-AC-05 and UX-AC-10 at unit level).
- Determinism (PRD §4): `JSON.stringify(steps)` is identical across two runs; snapshots are allowed.
- Performance (UX-AC-11): the largest reference input must build all steps in < 300 ms in Vitest
  (`performance.now()`, best of 3 runs, so a slow CI machine does not flake).

### 1.4 Hand verification log (spot checks done by QA, beyond the script)

| Case | Hand computation |
|---|---|
| DET-R03 | Laplace on row 1: 0·(3) − 2·(3 − 0) + 1·(0 − 2) = −8. Row reduction: R1↔R2; R3 − 2R1 = (0, −2, 3); R3 − (−1)R2 = (0, 0, 4); det = (−1)¹·1·2·4 = −8. |
| DET-R05 | U diagonal 1/2, −5/3, 29/20, −157/29, no swaps: (1/2)(−5/3)(29/20)(−157/29) = 785/120 = 157/24. |
| DET-R06 | U diagonal 2, 1/2, −11, −122/11, 56/61: 2·(1/2)·(−11)·(−122/11)·(56/61) = 122·56/61 = 112. Same value as the constant term of CP-R13. |
| DET-R10 | (1/2)(1/5) − (1/3)(1/4) = 1/10 − 1/12 = 1/60. |
| DET-R11 | Row 2 has one non-zero: +3·det[[1,2,0],[4,5,6],[0,7,8]] = 3·(1·(40−42) − 2·(32−0)) = 3·(−66) = −198. |
| MUL-R01 | c₁₁ = 2·3 + (−1)·4 + 0·5 = 2; c₁₂ = 2·1 + (−1)(−2) + 0 = 4; c₂₁ = 3 + 12 + 20 = 35; c₂₂ = 1 − 6 + 0 = −5. |
| MUL-R06 | 3/8 + 2 = 19/8; 1 − 1/5 = 4/5; 1/2 − 3/2 = −1; 4/3 + 3/20 = 89/60. |
| CP-R04 | −(λ−3)²(λ−5) = −(λ³ − 11λ² + 39λ − 45). tr = 11, det = 45. |
| CP-R05 | (λ−2)²(λ+1)(λ−1/2) = λ⁴ − 7/2λ³ + 3/2λ² + 4λ − 2. |
| CP-R06 | (λ−1)(λ²−λ−1) = λ³ − 2λ² + 1; ×(λ−3)² gives λ⁵ − 8λ⁴ + 21λ³ − 17λ² − 6λ + 9; p = −(that). |
| CP-R12 | (λ−1)(λ−2)(λ−4) = λ³ − 7λ² + 14λ − 8; p = −(that); candidates ±1, ±2, ±4, ±8. |
| JF-R05 | tr = 6 = 3·2, det = 1·7 − 1·(−1) = 8 = 2³; A − 2I has row3 = −row1 + row2, so rank 2 and g(2) = 1. |
| JF-R02/R06/R07/R17/R19 | Trace equals the sum of the eigenvalues with multiplicity (7, 12, 4, 5, 5). |
| GS-R01 | u₂ = (1,0,1) − ½(1,1,0) = (½, −½, 1); u₃ = (0,1,1) − ½(1,1,0) − ⅓(½,−½,1) = (−⅔, ⅔, ⅔). |
| GS-R14 | u₃ = (¾, −¼, −¼, −¼) + 3/10·(−3/2, −1/2, 1/2, 3/2) = (3/10, −2/5, −1/10, 1/5). |

---

## 2. Environments

| ID | Environment | Used for |
|---|---|---|
| ENV-1 | Node ≥ 20, Vitest (`npm test`) | Unit tests. |
| ENV-2 | Playwright **Chromium desktop** (Desktop Chrome, 1280×720), project `chromium` | All e2e and a11y specs. |
| ENV-3 | Playwright **Chromium 360×740**, project `mobile` | All e2e specs again at mobile width (UX-AC-07, docked controls, drawer). |
| ENV-4 | ENV-2/3 with `reducedMotion: 'reduce'` and/or `colorScheme: 'dark'` | UX-AC-06, UX-AC-08 (dark), theme. |
| ENV-5 | Static build (`npm run build`) served from a **sub-path** (e.g. `/la/`) | UX-AC-12 (relative `base`, no backend). |
| ENV-M | Manual: latest Chrome + Firefox desktop; one real phone (Android Chrome or iOS Safari); NVDA or VoiceOver for one feature | §8 manual checklist. Firefox/Safari are smoke only (not a release gate in v1). |

The e2e web server is `LA_DEMO=1 npm run build && npm run preview` on port 4173 (see `playwright.config.ts`).

---

## 3. Entry and exit criteria per feature PR

### 3.1 Entry (QA starts verifying)

1. The branch `feature/<name>` is rebased on `main`, and CI (`checks` + `e2e`) is green.
2. The package file set of ARCHITECTURE §9 exists: `algorithm.ts`, `algorithm.test.ts`, `presets.ts` (≥ 3 presets),
   `page.ts` (not the stub), `tests/e2e/<id>.spec.ts`.
3. The PR description lists the ACs it claims and any deviation from PRD/DESIGN.
4. No edits to shared folders (`src/core|latex|steps|ui|styles`) in the feature branch (ARCHITECTURE §3, §8.3).
   (QA's own changes to `tests/` and `vite.config.ts` test include are the exception.)

### 3.2 Exit (QA signs off)

1. Every **automated** test case for the feature in §6–§7 exists (titled with its AC ID) and passes on ENV-1/2/3.
2. All reference cases of the feature produce the exact final result **and** the intermediate values
   named in the test cases.
3. `validateSteps` is clean for every preset and reference case; no decimals anywhere (UX-AC-10).
4. The common UX cases (§8) that apply to the feature pass on its page.
5. The manual checklist (§8) is done for the feature in light, dark and reduced motion.
6. No open **S1 or S2** defect. S3/S4 defects are filed as issues and accepted by the PM.
7. Line coverage of `src/features/<id>/algorithm.ts` ≥ 90 % (`npm run test:coverage`).

### 3.3 Release exit (all five features merged)

All of §3.2 for every feature, the traceability matrix (§10) has no uncovered AC, and the full
Playwright suite passes three times in a row (flake check).

---

## 4. Defect severity

| Severity | Definition | Examples | Merge? |
|---|---|---|---|
| **S1 Critical** | Wrong mathematics in a result, a crash, an uncaught error, or a blank page. | det of DET-R05 ≠ 157/24; Jordan page throws on JF-R15; AP ≠ PJ. | Blocks merge. |
| **S2 Major** | An AC fails without wrong final math: wrong or missing intermediate step, a decimal shown, a broken control, an a11y serious/critical violation, horizontal page scroll at 360 px, a lost URL state. | Multiplier shown as 0.5; row swap without sign note; Next works but ← does not; axe `color-contrast` serious. | Blocks merge. |
| **S3 Minor** | Behaviour or visual deviates from DESIGN, but the task can be completed and the math is right. | Transition 900 ms instead of 400–600 ms; highlight colour off-token; title > 48 chars. | Merge allowed with an issue. |
| **S4 Trivial** | Cosmetic or wording. | Typo in explanation; 1 px misalignment. | Merge allowed. |

Priority is set by the PM. As a default, S1/S2 are fixed in the same PR, S3 within the release, and S4 when convenient.

---

## 5. Reference inputs (all features)

Matrices are written row-major, `[[row1],[row2],…]`. "→" gives the exact expected result. The full
data, including every intermediate value, is in `tests/fixtures/reference-cases.ts`.

### 5.1 Matrix multiplication (`MUL_CASES`)

| Ref | Input | Expected |
|---|---|---|
| MUL-R01 | A = [[2,−1,0],[1,3,4]] (2×3), B = [[3,1],[4,−2],[5,0]] (3×2) | C = [[2,4],[35,−5]], 2×2 |
| MUL-R02 | A = [[1,2,3]], B = [[4],[5],[6]] | C = [[32]] |
| MUL-R03 | A = [[1],[2],[3]], B = [[4,5,6]] | C = [[4,5,6],[8,10,12],[12,15,18]] |
| MUL-R04 | A = [[1,2],[3,4],[5,6]] (3×2), B = [[1,0],[0,1],[1,1]] (3×2) | Mismatch: A has **2** columns, B has **3** rows. B·A also undefined (p = 2 ≠ m = 3). |
| MUL-R05 | A = [[1,2,3],[4,5,6]] (2×3), B = [[1,2],[3,4]] (2×2) | Mismatch: **3** vs **2**. B·A defined (p = m = 2): B·A = [[9,12,15],[19,26,33]] |
| MUL-R06 | A = [[1/2,1/3],[2/3,−1/4]], B = [[3/4,2],[6,−3/5]] | C = [[19/8,4/5],[−1,89/60]] |
| MUL-R07 | A = [[1,2],[3,4]], B = [[5,6],[7,8]] | C = [[19,22],[43,50]] |
| MUL-R08 | A = I₃, B = [[2,−3,1],[0,4,5],[7,1/2,−1]] | C = B |
| MUL-R09 | A = 0₂ₓ₂, B = [[3,−1],[2,5]] | C = 0₂ₓ₂ |
| MUL-R10 | A = [[1,−2,3,0,4],[2,1,−1,3,0],[0,5,2,−2,1],[−3,0,1,4,2],[1,1,1,1,1]], B = [[2,0,−1,1,3],[1,4,0,−2,1],[0,−1,3,2,0],[5,2,1,0,−1],[−1,3,2,1,4]] | C = [[−4,1,16,15,17],[20,11,−2,−2,4],[−6,17,6,−5,11],[12,13,14,1,−5],[7,8,5,2,7]] |
| MUL-R11 | A = [[3]], B = [[−4]] | C = [[−12]] |
| MUL-R12 | A = [[0,−1],[1,0]], B = [[2,0],[0,3]] | C = [[0,−3],[2,0]] |
| MUL-R13 | A = [[0.5, 1.5]] (typed as decimals), B = [[2],[0.25]] | Inputs normalise to 1/2, 3/2, 1/4. C = [[11/8]] |

### 5.2 Determinant (`DET_CASES`)

| Ref | Input | det | Row reduction (PRD F1: first non-zero pivot, no scaling) |
|---|---|---|---|
| DET-R01 | I₃ | 1 | No ops, s = 0. |
| DET-R02 | [[2,1],[1,3]] | 5 | 2×2: ad − bc = 2·3 − 1·1. |
| DET-R03 | [[0,2,1],[1,1,0],[2,0,3]] | −8 | R1↔R2; R3 − 2·R1; R3 − (−1)·R2; U = [[1,1,0],[0,2,1],[0,0,4]]; s = 1; (−1)¹·1·2·4. |
| DET-R04 | [[1,2,3],[4,5,6],[7,8,9]] | 0 (singular) | R2 − 4R1; R3 − 7R1; R3 − 2R2; **column 3 has no pivot**. |
| DET-R05 | [[1/2,1,0,2],[1,1/3,1,0],[0,2,1/4,1],[3,0,1,−1]] | 157/24 | Multipliers in order: 2 (R2,R1), 6 (R4,R1), −6/5 (R3,R2), 18/5 (R4,R2), −52/29 (R4,R3). U diag 1/2, −5/3, 29/20, −157/29. |
| DET-R06 | [[2,−1,0,3,1],[1,0,2,−1,4],[0,3,1,2,−2],[4,1,−1,0,3],[−2,2,3,1,0]] | 112 | 9 eliminations (multipliers 1/2, 2, −1, 6, 6, 2, 13/11, 1/11, −41/61), no swaps. U diag 2, 1/2, −11, −122/11, 56/61. |
| DET-R07 | [[−7]] | −7 | Single step. |
| DET-R08 | [[1,2,3],[0,0,0],[4,5,6]] (zero row) | 0 (singular) | R3 − 4R1 → (0,−3,−6); **R2↔R3** (s = 1); **column 3 has no pivot**. |
| DET-R09 | 0₃ₓ₃ | 0 (singular) | **Column 1 has no pivot** immediately. |
| DET-R10 | [[1/2,1/3],[1/4,1/5]] | 1/60 | 2×2 formula. |
| DET-R11 | [[1,0,2,0],[0,3,0,0],[4,0,5,6],[0,0,7,8]] | −198 | Cofactor auto line: **row 2** (3 zeros; column 2 also has 3, rows win). |
| DET-R12 | [[1,2,3],[0,4,5],[0,6,7]] | −2 | Cofactor auto line: **column 1** (2 zeros; every row has ≤ 1). |
| DET-R13 | [[1,2,3],[0,4,5],[0,0,6]] | 24 | Cofactor auto line: **row 3** under the foundation tie rule (see ambiguity A-1). |
| DET-R14 | [[0.5,2],[1.25,3]] typed as decimals | −1 | Inputs normalise to 1/2, 5/4. 3/2 − 5/2 = −1. |

### 5.3 Characteristic polynomial (`CP_CASES`), p(λ) = det(A − λI)

| Ref | A | p(λ) | Eigenvalues / factors |
|---|---|---|---|
| CP-R01 | [[2,1],[1,2]] | λ² − 4λ + 3 | (λ−1)(λ−3): 1, 3 |
| CP-R02 | [[0,−1],[1,0]] | λ² + 1 | irreducible; λ = ±i |
| CP-R03 | [[1,1],[1,0]] | λ² − λ − 1 | irreducible; λ = (1 ± √5)/2 |
| CP-R04 | [[4,0,1],[2,3,2],[1,0,4]] | −λ³ + 11λ² − 39λ + 45 | −(λ−3)²(λ−5): 3 (×2), 5 |
| CP-R05 | [[2,1,0,3],[0,−1,4,1],[0,0,2,5],[0,0,0,1/2]] (upper triangular) | λ⁴ − 7/2λ³ + 3/2λ² + 4λ − 2 | (λ+1)(λ−1/2)(λ−2)²: −1, 1/2, 2 (×2) |
| CP-R06 | [[2,1,0,1,0],[1,2,0,0,1],[0,0,1,1,0],[0,0,1,0,0],[0,0,0,0,3]] | −λ⁵ + 8λ⁴ − 21λ³ + 17λ² + 6λ − 9 | −(λ−1)(λ−3)²(λ²−λ−1): 1, 3 (×2), (1 ± √5)/2 |
| CP-R07 | [[5]] | −λ + 5 | 5 |
| CP-R08 | 0₃ₓ₃ | −λ³ | (−λ)³: 0 (×3) |
| CP-R09 | [[0,0,2],[1,0,0],[0,1,0]] | −λ³ + 2 | no rational roots; residual λ³ − 2 (degree 3): "roots not computed exactly" |
| CP-R10 | [[1,2],[1,1]] | λ² − 2λ − 1 | λ = 1 ± √2 |
| CP-R11 | [[1/2,1],[1/4,1/2]] | λ² − λ | λ(λ−1): 0, 1 |
| CP-R12 | [[−1,2,−1],[−1,2,1],[4,−4,6]] | −λ³ + 7λ² − 14λ + 8 | −(λ−1)(λ−2)(λ−4) |
| CP-R13 | Same matrix as DET-R06 (dense 5×5) | −λ⁵ + 3λ⁴ + 15λ³ + 21λ² − 236λ + 112 | no rational roots; degree-5 residual: "roots not computed exactly" |

Sanity checks (CP-AC-03) for every row: λⁿ coefficient = (−1)ⁿ, λⁿ⁻¹ coefficient = (−1)ⁿ⁻¹·tr A,
constant = det A (e.g. CP-R04: −1, +11 = tr, 45 = det; CP-R13: −1, +3 = tr, 112 = det).
The monic form det(λI − A) = (−1)ⁿ p(λ) is stored as `monic`.

### 5.4 Diagonalization / Jordan form (`JF_CASES`)

Eigenvectors are the null-space basis of A − λI (free variable = 1, scaled to primitive integers).
`r` is the rank sequence rₖ = rank((A − λI)ᵏ), k = 1… up to stabilisation.

| Ref | A | Verdict | Eigen data (λ: a, g, r, blocks, eigenvectors) | J (or D) |
|---|---|---|---|---|
| JF-R01 | [[4,1],[2,3]] | diagonalizable | 2: 1,1, (−1,2); 5: 1,1, (1,1) | diag(2,5) |
| JF-R02 | [[−1,2,−1],[−1,2,1],[4,−4,6]] | diagonalizable | 1: (1,1,0); 2: (1,2,1); 4: (0,1,2) | diag(1,2,4) |
| JF-R03 | [[4,0,1],[2,3,2],[1,0,4]] | diagonalizable (repeated λ) | 3: a=2, g=2, (0,1,0), (−1,0,1); 5: (1,2,1) | diag(3,3,5) |
| JF-R04 | [[1,1],[0,1]] | **not** (λ = 1) | 1: a=2, g=1, r=[1,0], blocks [2], (1,0) | [[1,1],[0,1]] |
| JF-R05 | [[1,1,0],[0,2,1],[1,−1,3]] | **not** (λ = 2) | 2: a=3, g=1, r=[2,1,0], blocks [3], (1,1,0) | J₃(2) |
| JF-R06 | [[2,2,−2,1],[0,3,0,0],[0,0,3,0],[−1,2,−2,4]] | **not** (λ = 3) | 3: a=4, g=3, r=[1,0], blocks [2,1,1]; eigvecs (2,1,0,0), (−2,0,1,0), (1,0,0,1) | J₂(3) ⊕ 3 ⊕ 3 |
| JF-R07 | [[0,2,−2,1],[−1,2,−1,1],[−1,1,0,1],[−1,2,−2,2]] | **not** (λ = 1) | 1: a=4, g=2, r=[2,0], blocks [2,2]; eigvecs (0,1,1,0), (1,0,0,1) | J₂(1) ⊕ J₂(1) |
| JF-R08 | [[0,−1],[1,0]] | unsupported (non-rational) | p = λ² + 1, λ = ±i, distinct → "diagonalizable over ℂ" | none |
| JF-R09 | [[−1,2,−1],[0,1,1],[4,−4,5]] | **not** (λ = 1) | 1: a=2, g=1, r=[2,1], blocks [2], (1,1,0); 3: (0,1,2) | J₂(1) ⊕ 3 |
| JF-R10 | [[−1,1,0],[0,0,1],[1,−1,1]] (nilpotent) | **not** (λ = 0) | 0: a=3, g=1, r=[2,1,0], blocks [3], (1,1,0) | J₃(0) |
| JF-R11 | 2I₃ | diagonalizable | 2: a=3, g=3, r=[0], e₁, e₂, e₃ | 2I₃, P = I |
| JF-R12 | diag(−1,3) | diagonalizable | −1: (1,0); 3: (0,1) | diag(−1,3), P = I |
| JF-R13 | [[7]] | diagonalizable | 7: (1) | [[7]] |
| JF-R14 | [[1,1],[1,0]] | unsupported | p = λ² − λ − 1, λ = (1 ± √5)/2, distinct → ℂ note | none |
| JF-R15 | [[0,2,0,0],[1,0,0,0],[0,0,0,2],[0,0,1,0]] | unsupported | p = λ⁴ − 4λ² + 4 = (λ² − 2)²; **not** square-free → **no** ℂ note; residual is degree 4 (see A-4) | none |
| JF-R16 | [[2,0,0],[0,0,−1],[0,1,0]] | unsupported | p = −λ³ + 2λ² − λ + 2 = −(λ−2)(λ²+1); rational 2, λ = ±i; distinct → ℂ note | none |
| JF-R17 | [[1,2,−2,1],[0,2,0,0],[3,−3,5,−3],[5,−4,4,−3]] | **not** (λ = 2) | −1: (0,0,1,2); 2: a=3, g=2, r=[2,1], blocks [2,1]; eigvecs (0,1,1,0), (1,0,0,1) | [[−1,0,0,0],[0,2,1,0],[0,0,2,0],[0,0,0,2]] |
| JF-R18 | [[1,1],[1,1]] (singular) | diagonalizable | 0: (−1,1); 2: (1,1) | diag(0,2) |
| JF-R19 | [[−3,4,−4,2],[1,0,2,−1],[−1,1,1,1],[−8,8,−8,7]] | diagonalizable | −1: (1,0,0,1); 1: (1,1,0,0); 2: (0,1,1,0); 3: (0,0,1,2) | diag(−1,1,2,3) |
| JF-R20 | diag(3,−1) (not ascending) | diagonalizable | −1: (0,1); 3: (1,0) | diag(−1,3), P = [[0,1],[1,0]] (see A-3) |

Reference P and P⁻¹ (from the deterministic chain rule of ARCHITECTURE WP-4) are in the fixture. For example,
JF-R05: P = [[1,−1,1],[1,0,0],[0,1,0]], P⁻¹ = [[0,1,0],[0,0,1],[1,−1,1]]; JF-R06: P = [[−1,1,2,−2],[0,0,1,0],[0,0,0,1],[−1,0,0,0]].
P is not unique, so tests **must** assert AP = PJ and invertibility; equality with the reference P is a determinism check only.

### 5.5 Gram–Schmidt (`GS_CASES`)

Input vectors are entered as **columns** of the n×k grid (unless the "vectors as rows" toggle is on).
Projections use the unnormalised u's (PRD F5 step 3). e = u/‖u‖, entries rationalised.

| Ref | Vectors | Key steps | Orthonormal basis |
|---|---|---|---|
| GS-R01 | (1,1,0), (1,0,1), (0,1,1) | v₂: v·u₁ = 1, u₁·u₁ = 2, coef 1/2 → u₂ = (1/2,−1/2,1). v₃: coefs 1/2 (1/2) and 1/3 (v·u₂ = 1/2, u₂·u₂ = 3/2) → u₃ = (−2/3,2/3,2/3) | (√2/2, √2/2, 0), (√6/6, −√6/6, √6/3), (−√3/3, √3/3, √3/3); norms √2, √6, √3 |
| GS-R02 | (3,4), (1,0) | coef 3/25 → u₂ = (16/25,−12/25) → (4,−3) | (3/5, 4/5), (4/5, −3/5); norms 5, 5 (rational) |
| GS-R03 | (1,2), (2,1) | coef 4/5 → u₂ = (6/5,−3/5) → (2,−1) | (√5/5, 2√5/5), (2√5/5, −√5/5) |
| GS-R04 | (1,0,1), (0,1,1), (1,1,2) | v₃: coefs 3/2 and 1 → u₃ = 0: **v₃ dependent, skipped** | (√2/2, 0, √2/2), (−√6/6, √6/3, √6/6); rank 2 |
| GS-R05 | (1,2,3), (2,4,6), (1,0,1) | v₂: coef 28/14 = 2 → u₂ = 0: **v₂ dependent**; v₃: coef 4/14 = 2/7 → (5/7,−4/7,1/7) | (√14/14, √14/7, 3√14/14), (5√42/42, −2√42/21, √42/42); rank 2 |
| GS-R06 | (1,2), (3,4), (5,6) (k = 3 > n = 2) | v₂: coef 11/5 → (4/5,−2/5); v₃: coefs 17/5 and 2 → 0: **v₃ dependent** | (√5/5, 2√5/5), (2√5/5, −√5/5); rank 2 |
| GS-R07 | (0,0,0) ×3 | all zero | empty basis + "The span is the zero space; its orthonormal basis is empty." |
| GS-R08 | (1,1,0), (1,−1,0), (0,0,2) | every projection coef 0 ("already orthogonal") | (√2/2, √2/2, 0), (√2/2, −√2/2, 0), (0,0,1) |
| GS-R09 | (3/5,4/5), (−4/5,3/5) | coef 0; ‖u‖ = 1 for both | (3/5, 4/5), (−4/5, 3/5) |
| GS-R10 | (1,1,1,1,1), (1,1,1,1,0), (1,1,1,0,0), (1,1,0,0,0), (1,0,0,0,0) | coefs: 4/5; 3/5, 3/4; 2/5, 1/2, 2/3; 1/5, 1/4, 1/3, 1/2 | uInt (1,1,1,1,1), (1,1,1,1,−4), (1,1,1,−3,0), (1,1,−2,0,0), (1,−1,0,0,0); norms √5, 2√5, 2√3, √6, √2 |
| GS-R11 | (−3) (n = 1) | | (−1) |
| GS-R12 | (−3), (5) | coef −15/9 = −5/3 → 0: v₂ dependent | (−1) |
| GS-R13 | (0,0,0), (1,2,2), (2,0,1) | v₁ "zero vector, skipped"; u₁ = v₂; v₃ coef 4/9 → (14/9,−8/9,1/9) | (1/3, 2/3, 2/3), (14√29/87, −8√29/87, √29/87); norms 3, 3√29 |
| GS-R14 | (1,1,1,1), (1,2,3,4), (1,0,0,0) (n = 4) | coefs 5/2; 1/4, −3/10 | (1/2,1/2,1/2,1/2), (−3√5/10, −√5/10, √5/10, 3√5/10), (√30/10, −2√30/15, −√30/30, √30/15) |
| GS-R15 | (1,7), (1,0) | ‖(1,7)‖ = √50 = **5√2**; coef 1/50 | (√2/10, 7√2/10), (7√2/10, −√2/10) |
| GS-R16 | (1/2,1/2,0), (0,1/3,1/3) | v·u = 1/6, u·u = 1/2, coef 1/3 → (−1/6,1/6,1/3) | (√2/2, √2/2, 0), (−√6/6, √6/6, √6/3) |

---

## 6. Feature test cases

Columns: **ID**, **AC** (linked acceptance criteria), **Type** (unit / e2e / a11y / manual),
**Pre** (preconditions), **Input**, **Expected**. "All R" means every reference case of that feature.
Unless stated, unit preconditions are "algorithm imported, default options" and e2e preconditions
are "page open in ENV-2 and ENV-3, no console errors collected".

### 6.1 Matrix multiplication (WP-1, `multiply.html`)

| ID | AC | Type | Pre | Input | Expected |
|---|---|---|---|---|---|
| TC-MUL-01 | MUL-AC-01, MUL-AC-02 | unit | granularity = entry | MUL-R01 | Dimension step shows "(2×3)·(3×2)", inner 3 = 3 highlighted, result size 2×2. Final C = [[2,4],[35,−5]]. |
| TC-MUL-02 | MUL-AC-01 | unit | | All R with a product (R01–R03, R06–R13) | Final C equals the fixture `product` exactly (string compare). |
| TC-MUL-03 | MUL-AC-07 | unit | | MUL-R02 (1×3·3×1) | One entry step: 1·4 + 2·5 + 3·6 = 4 + 10 + 18 = 32. C = [[32]] (1×1). |
| TC-MUL-04 | MUL-AC-07 | unit | | MUL-R03 (3×1·1×3) | 9 entry steps, each with a single product. C = [[4,5,6],[8,10,12],[12,15,18]]. |
| TC-MUL-05 | MUL-AC-03 | unit + e2e | | MUL-R04 | Exactly one step (dimension check) with an error callout naming **2** (columns of A) and **3** (rows of B), both highlighted. No product step, no C values. "Try B·A" **not** shown. |
| TC-MUL-06 | MUL-AC-03 | unit + e2e | | MUL-R05 | Error names **3** and **2**. "Try B·A" visible. Clicking it swaps the inputs (A = [[1,2],[3,4]], B = [[1,2,3],[4,5,6]]) and visualizes; final C = [[9,12,15],[19,26,33]]. |
| TC-MUL-07 | MUL-AC-04 | unit | entry mode, showProducts off | MUL-R01, R03, R10 | Entry steps = m·p = 4, 9, 25, in row-major order (1,1),(1,2),…; total steps = m·p + 2 (dimension + final). With showProducts on, the number of *entry* steps is still m·p (see A-2). |
| TC-MUL-08 | MUL-AC-06 | unit | granularity = row | MUL-R01, R02, R10 | Exactly m row steps: 2, 1, 5 (plus dimension and final). Row step i shows all p dot products of row i. |
| TC-MUL-09 | MUL-AC-05 | unit | entry mode | MUL-R01, entry (1,1) | Step TeX contains all n = 3 products `2·3 + (−1)·4 + 0·5` before the values `6 − 4 + 0` and the sum `2`. Cells with an operand/band role are exactly row 1 of A and column 1 of B (no other A/B cells). |
| TC-MUL-10 | MUL-AC-05 | e2e | entry mode, step for c₂₁ of MUL-R01 | Navigate to entry (2,1) | DOM: row 2 of A and column 1 of B carry the highlight role (class + non-colour cue); the value 35 lands in cell (2,1) of C. |
| TC-MUL-11 | MUL-AC-08 | unit | | MUL-R06 | C = [[19/8,4/5],[−1,89/60]]; every displayed value reduced (no `2/4`, `6/8`). Product terms shown as fractions. |
| TC-MUL-12 | MUL-AC-08, UX-AC-03 | unit + e2e | | MUL-R13 typed `0.5`, `1.5`, `2`, `0.25` | Cells normalise to `1/2`, `3/2`, `1/4`; C = [[11/8]]; no decimal anywhere in steps. |
| TC-MUL-13 | MUL-AC-01 | unit | | MUL-R08 (I·B), R09 (0·B), R11 (1×1), R12 (rotation·scale) | C = B; C = 0; C = [[−12]]; C = [[0,−3],[2,0]]. |
| TC-MUL-14 | MUL-AC-02 | e2e | | Set A to 2×3 and B to 3×4 with the **independent** size controls, Visualize | Dimension step text "2×4" result; changing B rows to 2 gives the mismatch state (D-6). |
| TC-MUL-15 | UX-AC-11 | unit | | MUL-R10, both granularities | All steps built in < 300 ms. |
| TC-MUL-16 | UX-AC-05, UX-AC-10 | unit | | Every preset and every MUL-R, both granularities, showProducts on/off | `validateSteps(steps)` = []. |
| TC-MUL-17 | PRD §4 | unit | | MUL-R01, R10 | Two runs give identical `JSON.stringify(steps)`. |
| TC-MUL-18 | UX-AC-04 | e2e | | Each preset ("2×2 · 2×2", "2×3 · 3×2", "Identity check", "Rotation · scale", …) | Loads, visualizes, reaches the last step; no console errors. ≥ 3 presets. |
| TC-MUL-19 | UX-AC-09 | e2e | | `?A=2,-1,0;1,3,4&B=3,1;4,-2;5,0&granularity=row#step=2` | Reload restores both matrices, row mode and step 2. |
| TC-MUL-20 | UX-AC-07 | e2e | ENV-3 | MUL-R10 (5×5·5×5) | `scrollWidth − clientWidth ≤ 0`; the stage scrolls internally; textbook layout stacks. |
| TC-MUL-21 | MUL-AC-05, UX-AC-06 | manual | light/dark, reduced motion | MUL-R01 | Falk layout: A left, B top, C at the intersection; matched pairs a₁ₖ↔bₖ₁ linked by colour **and** index/badge; value animates into its cell (instant with reduced motion). |

### 6.2 Determinant (WP-2, `determinant.html`)

| ID | AC | Type | Pre | Input | Expected |
|---|---|---|---|---|---|
| TC-DET-01 | DET-AC-01 | unit | method = row | All DET-R (R01–R14) | Final det equals the fixture: 1, 5, −8, 0, 157/24, 112, −7, 0, 0, 1/60, −198, −2, 24, −1. Result card label "invertible" for non-zero, "singular" for 0. |
| TC-DET-02 | DET-AC-08 | unit | method = cofactor | All DET-R with n ≤ 4 (all but R06) | Same det as TC-DET-01 for every case. |
| TC-DET-03 | DET-AC-02 | unit | method = row | All DET-R | No step uses a scale row operation. Every swap step says the determinant changes sign. Number of swap steps = fixture `swaps`. |
| TC-DET-04 | DET-AC-02 | unit | method = row | DET-R03 | Ops: R1↔R2 (sign flips, s = 1), R3 − 2·R1, R3 − (−1)·R2. Final formula: det = (−1)¹·1·2·4 = −8; U = [[1,1,0],[0,2,1],[0,0,4]] with the diagonal highlighted. |
| TC-DET-05 | DET-AC-03 | unit | method = row | DET-R05 | Multipliers shown in order, as reduced fractions: 2, 6, −6/5, 18/5, −52/29. The row after each step matches the elimination; U = fixture `upper` (diag 1/2, −5/3, 29/20, −157/29). |
| TC-DET-06 | DET-AC-03 | unit | method = row | DET-R06 | 9 elimination steps with multipliers 1/2, 2, −1, 6, 6, 2, 13/11, 1/11, −41/61; rows with an existing 0 in the pivot column are **not** given a step (R3 at column 1). |
| TC-DET-07 | DET-AC-04 | unit | method = row | DET-R04 | Ops R2 − 4R1, R3 − 7R1, R3 − 2R2, then a "Column 3 has no pivot … singular, det = 0" step, then the result (singular). |
| TC-DET-08 | DET-AC-04 | unit | method = row | DET-R08 (zero row), DET-R09 (zero matrix) | R08: R3 − 4R1, swap R2↔R3, then no pivot in column 3 → det 0, singular. R09: no pivot in column 1 at once. The explanation names the reason (zero row / zero matrix or missing pivot). |
| TC-DET-09 | DET-AC-05 | unit | method = cofactor, line = auto | DET-R11, R12, R13 | Auto line = row 2, column 1, row 3 respectively (fixture `autoLine`). |
| TC-DET-10 | DET-AC-05 | unit + e2e | method = cofactor | DET-R11 with line override `r1`, then `c3` | Expansion follows the chosen line; det still −198. The override is in the URL (`line=r1`). |
| TC-DET-11 | DET-AC-06 | unit | method = cofactor | DET-R11 (row 2) | Terms (2,1), (2,3), (2,4) shown as "0 · M = 0, skipped"; term (2,2) has sign (−1)^(2+2) = +; result 3·(−66) = −198. |
| TC-DET-12 | DET-AC-06 | unit | method = cofactor | DET-R05 (no zeros-led line) and every DET-R with n ≥ 3 | For every term (top level and minors), the displayed sign = (−1)^(i+j) (1-based i, j). |
| TC-DET-13 | DET-AC-07 | unit + e2e | | DET-R06 (5×5) | Cofactor tab is unavailable/disabled for 5×5 with an explanation (too many steps). Switching to cofactor with a 5×5 never computes; the cofactor size control max is 4. |
| TC-DET-14 | DET-AC-10 | unit + e2e | both methods | DET-R02, DET-R10 | A step shows ad − bc with a, b, c, d highlighted: 2·3 − 1·1 = 5; 1/2·1/5 − 1/3·1/4 = 1/10 − 1/12 = 1/60. |
| TC-DET-15 | DET-AC-01 (edge) | unit | | DET-R07 (1×1) | Exactly one step: det = −7. |
| TC-DET-16 | DET-AC-09 | unit | both methods | Every preset and DET-R | `validateSteps` = []; every non-final step has ≥ 1 highlighted cell (a cell with a role). |
| TC-DET-17 | DET-AC-09 | e2e | no reduced motion | DET-R03, Next to the swap step | `document.getAnimations()` is non-empty during the transition; the two rows exchange positions (row 1 then reads 1, 1, 0). |
| TC-DET-18 | DET-AC-01, UX-AC-03 | unit + e2e | | DET-R14 typed `0.5`, `2`, `1.25`, `3` | Cells show 1/2, 5/4; det = −1. |
| TC-DET-19 | UX-AC-11 | unit | | DET-R06 (row), DET-R05 (cofactor 4×4) | All steps built in < 300 ms each. |
| TC-DET-20 | PRD §4 | unit | | DET-R05, R06 | Identical JSON across runs. |
| TC-DET-21 | UX-AC-04 | e2e | | Presets "3×3 with a zero row-friendly column", "Needs a row swap", "Singular (det = 0)", "4×4 sparse" | Each loads and computes on both tabs (when n ≤ 4), no console errors. |
| TC-DET-22 | UX-AC-09 | e2e | | `?A=0,2,1;1,1,0;2,0,3&method=cofactor&line=c1#step=3` | Reload restores matrix, tab, line and step 3. |
| TC-DET-23 | UX-AC-07 | e2e | ENV-3 | DET-R06 | No page-level horizontal scroll. |
| TC-DET-24 | DET-AC-09, UX-AC-08 | manual | light/dark/reduced | DET-R03, DET-R11 | Swap rows physically exchange; target row fades to new values; eliminated entry animates to 0; running factor chip ×(−1); cofactor: struck row/column, minor slides out, running-sum panel updates. Transitions 400–600 ms. |

### 6.3 Characteristic polynomial (WP-3, `charpoly.html`)

| ID | AC | Type | Pre | Input | Expected |
|---|---|---|---|---|---|
| TC-CP-01 | CP-AC-01 | unit | | All CP-R (R01–R13) | Expanded p(λ) coefficients equal the fixture `poly` exactly (see §5.3). |
| TC-CP-02 | CP-AC-02 | unit | | CP-R12 (3×3), CP-R13 (5×5) | In the A → A − λI step, only diagonal cells change (now `a_ii − λ`); every off-diagonal cell keeps its value and key. |
| TC-CP-03 | CP-AC-03 | unit | | All CP-R | Three ticked checks are shown and pass: λⁿ coefficient = (−1)ⁿ; λⁿ⁻¹ coefficient = (−1)ⁿ⁻¹·tr A; constant = det A. CP-R04: −1, 11 (tr 11), 45 (det 45). CP-R13: −1, 3, 112. CP-R07 (n = 1): −1 and constant 5 = tr = det. |
| TC-CP-04 | CP-AC-04 | unit | | CP-R01, R04, R05, R06, R08, R11, R12 | Rational roots with multiplicities, ascending: {1,3}; {3²,5}; {−1, 1/2, 2²}; {1, 3²}; {0³}; {0,1}; {1,2,4}. |
| TC-CP-05 | CP-AC-04 | unit | | CP-R04, CP-R12 | One synthetic-division step per root found (R04: 3 steps, root 3 twice then 5; R12: 3 steps). R12 lists candidates ±1, ±2, ±4, ±8. |
| TC-CP-06 | CP-AC-05 | unit | | CP-R02, R03, R10, R06 | Exact roots: ±i; (1 ± √5)/2; 1 ± √2; (1 ± √5)/2 for the quadratic factor of R06. TeX uses `\pm` and `\sqrt{}`; no decimals in any step. |
| TC-CP-07 | CP-AC-06 | unit + e2e | | CP-R09 (λ³ − 2), CP-R13 (degree-5 residual) | Factor shown with "no rational roots; roots not computed exactly". No error thrown, no console error, result card still renders. |
| TC-CP-08 | CP-AC-07 | unit | | CP-R07, CP-R01, CP-R12 | Both forms shown: R07 det(A − λI) = 5 − λ, det(λI − A) = λ − 5; R01 identical (n even); R12 λ³ − 7λ² + 14λ − 8 (monic) vs −λ³ + 7λ² − 14λ + 8. A note explains the conventions. |
| TC-CP-09 | CP-AC-08 | e2e | | CP-R12 (3×3), then CP-R02 (2×2, complex roots) | "Continue to diagonalization" opens `jordan.html` with the same A in the query (inputs match cell by cell). Shown for R02 too (n ≤ 4, D-11). |
| TC-CP-10 | CP-AC-08 | e2e | | CP-R13 (5×5) | No "Continue to diagonalization" link. |
| TC-CP-11 | CP-AC-01 (edges) | unit | | CP-R05 (triangular), CP-R08 (zero), CP-R07 (1×1) | Triangular note "eigenvalues are the diagonal entries" for R05/R08/R07 (`triangular = true`); R08 shows (−λ)³; R07 p(λ) = 5 − λ. |
| TC-CP-12 | CP-AC-01 | unit | | CP-R11 (fractions) | p = λ² − λ (the constant 1/4 − 1/4 cancels); roots 0, 1. |
| TC-CP-13 | UX-AC-11 | unit | | CP-R13 (dense 5×5) | All steps built in < 300 ms. |
| TC-CP-14 | UX-AC-05, UX-AC-10 | unit | | Every preset and CP-R | `validateSteps` = []; determinism (identical JSON). |
| TC-CP-15 | UX-AC-04 | e2e | | Presets "2×2 distinct", "3×3 triangular", "3×3 integer roots", "Rotation (complex roots)" | Each loads and computes, no console errors. |
| TC-CP-16 | UX-AC-07, UX-AC-09 | e2e | ENV-3 for 360 px | CP-R13 | No page-level horizontal scroll with polynomial ("wide") cells; URL reload restores A and step. |
| TC-CP-17 | CP-AC-01 (visual) | manual | | CP-R04, CP-R06 | λ slides onto the diagonal; term collector colours like powers and merges them; factor tree; the plot marks real roots 3 and 5 (R04) with exact integer axis labels; nothing is printed as a decimal. |

### 6.4 Diagonalization / Jordan form (WP-4, `jordan.html`)

| ID | AC | Type | Pre | Input | Expected |
|---|---|---|---|---|---|
| TC-JF-01 | JF-AC-01 | unit | | JF-R01, R02, R03, R11, R12, R13, R18, R19, R20 | Verdict "diagonalizable"; D = fixture J (e.g. R03 diag(3,3,5)); A·P = P·D exactly. |
| TC-JF-02 | JF-AC-02 | unit | | JF-R04, R05, R06, R07, R09, R10, R17 | Verdict "not diagonalizable" naming the eigenvalue(s) with g < a (1, 2, 3, 1, 1, 0, 2); block sizes [2], [3], [2,1,1], [2,2], [2]+[1], [3], [1]+[2,1]; A·P = P·J exactly. |
| TC-JF-03 | JF-AC-03 | unit + e2e | | All JF-R with kind `ok` | P is invertible, P·P⁻¹ = I, and P⁻¹ is shown in the result. With the WP-4 chain rule, P and P⁻¹ equal the fixture (determinism). |
| TC-JF-04 | JF-AC-04 | unit | | JF-R17, JF-R20, JF-R06 | R17 J = [[−1,0,0,0],[0,2,1,0],[0,0,2,0],[0,0,0,2]] (−1 first; then the 2-block before the 1-block); R20 D = diag(−1,3); R06 J₂(3) ⊕ 3 ⊕ 3. Every 1 is on the superdiagonal, inside a block. |
| TC-JF-05 | JF-AC-05 | unit | | JF-R03, R06, R07, R17, R11 | Shown g(λ) = n − rank(A − λI): g(3) = 3 − 1 = 2; g(3) = 4 − 1 = 3; g(1) = 4 − 2 = 2; g(2) = 4 − 2 = 2; g(2) = 3 − 0 = 3. |
| TC-JF-06 | JF-AC-06 | unit | | JF-R04, R05, R06, R07, R09, R10, R17 | Rank table rₖ: [1,0], [2,1,0], [1,0], [2,0], [2,1], [2,1,0], [2,1] (λ = 2 in R17). Derived counts "blocks of size ≥ k" = r_{k−1} − r_k with r₀ = n, e.g. R06: ≥1: 3, ≥2: 1 → [2,1,1]; R07: ≥1: 2, ≥2: 2 → [2,2]. |
| TC-JF-07 | JF-AC-06 | unit | | JF-R05 | Chain steps: v₃ chosen in ker N³ \ ker N², then v₂ = N v₃, v₁ = N v₂, one step per vector; v₁ is an eigenvector (N v₁ = 0). |
| TC-JF-08 | JF-AC-07 | unit + e2e | | JF-R08 (rotation) | p = λ² + 1, λ = ±i, the "rational eigenvalues only" message, "A is diagonalizable over ℂ (distinct eigenvalues)", preset alternatives offered. No P computed, no error. |
| TC-JF-09 | JF-AC-07 | unit | | JF-R14, JF-R16 | R14: λ = (1 ± √5)/2 + ℂ note. R16: rational eigenvalue 2 and ±i shown, ℂ note. |
| TC-JF-10 | JF-AC-07 | unit + e2e | | JF-R15 ((λ² − 2)²) | Message shown, **no** ℂ note (not square-free), no error/blank page. Exact eigenvalues ±√2 not required (A-4). |
| TC-JF-11 | JF-AC-08 | e2e | | Size control; URL `?A=` with a 5×5 matrix | The size control cannot exceed 4×4; tooltip "Jordan form supports up to 4×4."; an oversize URL falls back to the default preset with an info callout. |
| TC-JF-12 | JF-AC-09 | unit | | JF-R01, R03, R06, R18 | Eigenvectors are primitive integer vectors equal to the fixture: (−1,2),(1,1); (0,1,0),(−1,0,1),(1,2,1); (2,1,0,0),(−2,0,1,0),(1,0,0,1); (−1,1),(1,1). |
| TC-JF-13 | JF-AC-10 | unit + e2e | | JF-R02, JF-R05 | Verification step shows AP and PJ (PD) side by side; all n² entries equal and each carries a tick (✓ / "matches" text for SR). |
| TC-JF-14 | JF-AC-01 (edges) | unit | | JF-R11 (2I), JF-R12 (diagonal), JF-R13 (1×1), JF-R18 (singular) | R11: every vector is an eigenvector, P = I. R12: one-step verdict, P = I. R13: trivially diagonal. R18: eigenvalue 0 handled normally. |
| TC-JF-15 | UX-AC-11 | unit | | JF-R19, JF-R07 | All steps built in < 300 ms. |
| TC-JF-16 | UX-AC-05, UX-AC-10 | unit | | Every preset and JF-R | `validateSteps` = []; determinism. |
| TC-JF-17 | UX-AC-04 | e2e | | Presets "Diagonalizable 2×2", "Diagonalizable 3×3", "Repeated λ, still diagonalizable", "Jordan block 2×2 (defective)", "3×3 with one 2-block" | Each computes; no console errors. |
| TC-JF-18 | UX-AC-04 | unit | | `randomJordanFriendly(n)` for n = 1…4, 50 draws each | Every result is kind `ok` (rational eigenvalues) and entries are small integers. |
| TC-JF-19 | UX-AC-07, UX-AC-09 | e2e | ENV-3 | JF-R07 (4×4) | No page-level horizontal scroll; URL reload restores A and step. |
| TC-JF-20 | JF-AC-01 (visual) | manual | | JF-R01, JF-R06 | n = 2 eigen-plane: eigenvector lines stretched, not rotated, by A; block diagram for R06; vectors fly into P's columns and λs into D/J. |

### 6.5 Gram–Schmidt (WP-5, `gram-schmidt.html`)

| ID | AC | Type | Pre | Input | Expected |
|---|---|---|---|---|---|
| TC-GS-01 | GS-AC-01 | unit | | All GS-R | Output vectors pairwise orthogonal (exact dot = 0), unit length (Σ eₖ² = 1 exactly), and span(e) = span(v) (rank of [V | E] = rank V = number of e's). |
| TC-GS-02 | GS-AC-02 | unit | | All GS-R (except R07) | Each eᵢ equals the fixture `unit` entries in input order, e.g. GS-R01 e₁ = (√2/2, √2/2, 0), e₂ = (√6/6, −√6/6, √6/3), e₃ = (−√3/3, √3/3, √3/3). |
| TC-GS-03 | GS-AC-03 | unit | | GS-R01, GS-R14, GS-R16 | Every projection step shows v·u, u·u and the reduced coefficient: R01 v₃→u₂: 1/2, 3/2, 1/3; R14 v₃→u₂: −3/2, 5, −3/10; R16: 1/6, 1/2, 1/3. |
| TC-GS-04 | GS-AC-04 | unit | | GS-R04, R05, R06, R12 | u = 0 for v₃, v₂, v₃, v₂ respectively; labelled "linearly dependent, skipped"; output count = rank = 2, 2, 2, 1; discarded list = [3], [2], [3], [2]. |
| TC-GS-05 | GS-AC-05 | unit + e2e | | GS-R07 (all zero) | Message "The span is the zero space; its orthonormal basis is empty."; empty basis; no error, no console error. |
| TC-GS-06 | GS-AC-06 | unit | | GS-R15, R10, R13 | Norms shown as simplified surds: √50 → 5√2; √20 → 2√5, √12 → 2√3; √261 → 3√29. No decimals anywhere. |
| TC-GS-07 | GS-AC-07 | unit | | GS-R01, GS-R10 | Verification shows QᵀQ = I₃ / I₅ with exact entries; off-diagonal zeros ticked. dim span = rank stated (3, 5). |
| TC-GS-08 | GS-AC-08 | e2e | | GS-R02 (n = 2), GS-R01 (n = 3) | The geometric canvas (vec-diagram) is visible and animates projection, subtraction (right-angle marker) and normalization; the 3D view rotates by drag and arrow keys. |
| TC-GS-09 | GS-AC-08 | e2e | | GS-R14 (n = 4), GS-R10 (n = 5) | No canvas; the column-panel view with colour-coded components and the dot-product table is used. |
| TC-GS-10 | GS-AC-09 | unit + e2e | | GS-R01 and GS-R06 entered as rows (toggle on) | Same orthonormal basis as the column entry; `vectorsFromMatrix(m, true)` equals `vectorsFromMatrix(mᵀ, false)`. |
| TC-GS-11 | GS-AC-04 (edge) | unit | | GS-R06 (k = 3 > n = 2) | An up-front info note says at least k − n = 1 vector will be dependent. |
| TC-GS-12 | GS-AC-01 (edges) | unit | | GS-R13, GS-R11, GS-R08, GS-R09 | R13: v₁ "zero vector, skipped", u₁ = v₂. R11: basis {(−1)}. R08: every projection is 0 with "already orthogonal". R09: ‖u‖ = 1 for both. |
| TC-GS-13 | UX-AC-11 | unit | | GS-R10 | All steps built in < 300 ms. |
| TC-GS-14 | UX-AC-05, UX-AC-10 | unit | | Every preset and GS-R | `validateSteps` = []; determinism. |
| TC-GS-15 | UX-AC-04 | e2e | | Presets "2D basis", "3D basis", "3D with a dependent vector", "Already orthogonal" | Each computes, no console errors. |
| TC-GS-16 | UX-AC-07, UX-AC-09 | e2e | ENV-3 | GS-R10 (5×5) | No page-level horizontal scroll; URL (`?A=…` + the rows-toggle option + `#step=4`) reload restores input, toggle and step. |
| TC-GS-17 | GS-AC-08 | manual | reduced motion on/off | GS-R01 | Arrows: v as arrow, projection dashed, subtraction animates to the orthogonal part, normalization grows/shrinks to the unit sphere; with reduced motion, instant change + highlight. |

---

## 7. Common UX and accessibility (all five pages)

Each e2e case runs on **every** feature page (parameterised over the five pages) in ENV-2 and ENV-3.

| ID | AC / Req | Type | Pre | Input | Expected |
|---|---|---|---|---|---|
| TC-UX-01 | UX-AC-01 | e2e | default preset visualized | Click Next, Prev, Play, Pause, Restart, timeline jump | Counter "Step i of N" updates; Prev `aria-disabled` on step 1; Next `aria-disabled` on step N; Play auto-advances and stops at N; Restart returns to 1; clicking a step in the list/timeline jumps to it. |
| TC-UX-02 | UX-AC-02 | e2e | | ←/→, Space, Home, End on `body`; then the same keys inside a matrix cell | Keys move/play/jump outside inputs; inside a cell the step does not change (arrow moves the caret/cell instead). |
| TC-UX-03 | UX-AC-03 | unit + e2e | | Accept: `3`, `-2`, `+7`, `2.5`, `.5`, `3/4`, `−1/3` (U+2212), `-6/8`, `0.25` | Valid; normalised display 3, −2, 7, 5/2, 1/2, 3/4, −1/3, −3/4, 1/4. |
| TC-UX-04 | UX-AC-03 | unit + e2e | | Reject: empty, `3//4`, `1/0`, `abc`, `1e3`, `sqrt(2)`, `1+2`, `x`, `1234567` (7 digits), `1/1234567` | Cell `aria-invalid="true"`, inline message (e.g. "Enter an integer, a fraction like 3/4, or a decimal like 2.5."), error summary links to the cell, Visualize blocked and focus moves to the first bad cell. |
| TC-UX-05 | UX-AC-04 | e2e | | Preset menu | ≥ 3 presets per page; each computes without console errors (feature cases TC-*-presets). |
| TC-UX-06 | UX-AC-05 | unit | | All presets + reference cases | `validateSteps` = [] (non-empty title, narration, TeX). |
| TC-UX-07 | UX-AC-06 | e2e | ENV-4 reduced motion (OS) and the in-app motion toggle | Next through 3 steps | No running animation with a transform (`document.getAnimations()` filter); state still changes and highlights. |
| TC-UX-08 | UX-AC-07 | e2e | ENV-3, and 320 px | Largest input per page (5×5; 4×4 Jordan; 5×5·5×5 multiply) | `documentElement.scrollWidth ≤ clientWidth`; the stage scrolls internally; the step list is a drawer. |
| TC-UX-09 | UX-AC-08 | a11y | light + dark | Every page at load **and** after Visualize at a middle step, and with the mobile drawer open | axe: zero serious/critical violations (wcag2a/2aa/21a/21aa). |
| TC-UX-10 | UX-AC-09 | e2e | | Change input, option and step; copy URL; open in a new page | Same feature, input, options and step restored. |
| TC-UX-11 | UX-AC-10 | unit + e2e | | Every step of every preset | Unit: `findDecimal` finds nothing. e2e: walk all steps and assert the visible stage + explanation text has no match for `/\d\.\d/`. |
| TC-UX-12 | UX-AC-11 | unit | | Largest reference input per feature (MUL-R10, DET-R06, CP-R13, JF-R19, GS-R10) | < 300 ms to build all steps. |
| TC-UX-13 | UX-AC-12 | e2e | ENV-5 | Load each page, Visualize, walk all steps | No request to another origin; no request at all after the initial load settles; the build works from a sub-path. |
| TC-UX-14 | UX-01 (no AC) | e2e | | Speed menu, Play | Speeds 0.5×/1×/1.5×/2× (D-9); auto-advance interval scales with speed. |
| TC-UX-15 | UX-03 (no AC) | e2e | | Paste `1 2 3\n4 5 6` and `1,2,3\n4,5,6` into cell (1,1); Random; Clear; Identity; +/− rows/cols; Tab and arrow keys | Grid resizes/fills; Random gives integers in [−5,5]; Clear empties and focuses (1,1); Identity fills I (square inputs); +/− stop at the feature's limits (1–5; Jordan 1–4). |
| TC-UX-16 | UX-12 (no AC) | e2e | | `?A=abc`, `?A=1,2;3` (ragged) | Default preset + dismissible info callout; never a blank page or uncaught error. |
| TC-UX-17 | UX-10 | e2e | | Navigate steps; Tab through controls | `aria-live` region announces each step's narration once; visible focus ring on every control; every cell labelled "A row i column j". |
| TC-UX-18 | UX-13, UX-14 (no AC) | e2e | | Landing page, nav, theme toggle | 5 feature cards with descriptions; nav marks the current page; theme follows the OS, toggles, persists across reload, no flash (existing `smoke.spec.ts`). |
| TC-UX-19 | PRD §3.6 | e2e | | Every page, walk all steps of the default preset | No console errors, no `pageerror`. |
| TC-UX-20 | UX-07 (no AC) | manual + e2e | | Next then Prev | Prev shows the previous state immediately or reverses the animation; the state equals the one first shown. |

---

## 8. Manual checklist (DESIGN §9 + PRD visual aids)

Done once per feature PR, in light, dark and reduced motion (ENV-M). Record pass/fail in the PR review.

- [ ] M-01 Every step changes at least one visible element and has a title + narration.
- [ ] M-02 Next/Prev/Space/Home/End work from anywhere outside inputs; timeline jump works by click, drag and keyboard.
- [ ] M-03 Transitions 400–600 ms at 1× (compound ≤ 900 ms); zero transforms with reduced motion (OS setting and toggle). (PRD allows 300–800 ms; DESIGN is stricter and is the target.)
- [ ] M-04 Light and dark: all text ≥ 4.5:1, UI boundaries ≥ 3:1 (spot-check with a contrast tool); theme persists; no flash on load.
- [ ] M-05 Roles (pivot, operand, result, changed, …) distinguishable in grayscale (DevTools "achromatopsia" emulation) (UX-08).
- [ ] M-06 Inputs accept `3`, `-2`, `2.5`, `.5`, `3/4`, `−1/3`; reject `3//4`, `1/0`, `abc`, empty; errors are announced and linked.
- [ ] M-07 No horizontal page scroll at 320 px; the stage scrolls internally.
- [ ] M-08 Screen reader (NVDA/VoiceOver) announces each step once, in plain words; math is read via MathML.
- [ ] M-09 Feature visual aids from PRD F1–F5 behave as specified (TC-MUL-21, TC-DET-24, TC-CP-17, TC-JF-20, TC-GS-17).
- [ ] M-10 Real phone: controls docked at the bottom, 44 px targets, drawer works.

---

## 9. Ambiguities and open questions (for PM / Tech Lead)

| # | Topic | Issue | QA assumption until decided |
|---|---|---|---|
| A-1 | DET cofactor tie-break | PRD: "ties go to the lowest index, rows before columns". If row 3 and column 1 tie (DET-R13), "lowest index" says column 1, "rows before columns" says row 3. `chooseExpansionLine` picks **any row before any column**. | Test the foundation rule (row 3). PM to confirm. |
| A-2 | MUL step count | MUL-AC-04 says "exactly m·p entry steps (plus the dimension and final steps)". ARCHITECTURE WP-1 adds per-product detail steps when `showProducts` is on (default for ≤ 3×3), so the **total** is larger. | Count *entry* steps (by step group/id), not total steps; total = m·p + 2 only with showProducts off. |
| A-3 | JF already diagonal | PRD edge case: "Already diagonal: one-step verdict. P = I." JF-AC-04 requires ascending eigenvalues. For diag(3,−1) (JF-R20) both cannot hold. | Ascending wins: D = diag(−1,3), P = [[0,1],[1,0]]. P = I only when the diagonal is already ascending (JF-R12). |
| A-4 | JF/CP non-rational, degree ≥ 4 residual | JF-AC-07 asks for exact eigenvalues "(quadratic case)". For (λ² − 2)² (JF-R15) the residual is a quartic; core does not split it into quadratics (PRD §8 out of scope). | Message + no error + no ℂ note; ±√2 not required. |
| A-5 | Rank sequence | "Compute rₖ … until they stabilise": should the first repeated value be displayed? | Fixture lists r₁… up to the first stable value, without the repeat (R04: [1,0]). Tests check the listed values are shown and correct, not the table length. |
| A-6 | GS projections and norms | Projections use the unnormalised u (PRD step 3) before the optional integer rescale (step 4). If an implementation projects onto rescaled u's, the shown dot products/coefficients differ (final e's do not). GS-AC-06's example "√8 → 2√2" only appears when ‖u‖ is taken **before** rescaling. | Trace values use un-rescaled u; normalization uses the primitive integer u (fixture `uInt`, `norm`). Tests assert the e's strictly, norms by simplified-surd form. |
| A-7 | GS zero vectors | For a zero input after kept vectors, are projection steps shown? Is a zero input in the "discarded" list? Label "zero vector, skipped" vs "linearly dependent, skipped". | Zero inputs: label "zero vector, skipped", no projections required, listed as discarded. |
| A-8 | Animation timing | PRD: 300–800 ms. DESIGN: 400–600 ms (compound ≤ 900 ms). | DESIGN range is the target; outside the PRD range is S2, inside PRD but outside DESIGN is S3. |
| A-9 | DET 2×2 on the row tab | "2×2 formula, used automatically when n = 2": is the row-reduction elimination still shown for 2×2? | Either method shows ad − bc (ARCHITECTURE WP-2); elimination steps for 2×2 are optional. Fixture ops for R02/R10/R14 are informative only. |
| A-10 | Entry digit limit | "Each numerator and denominator has at most 6 digits", applied to the reduced value (D-2). `0.0000001` = 1/10000000 has 8 digits; `2/4` is fine. Typed text vs reduced value is still open for decimals. | Reject when the reduced numerator or denominator exceeds 6 digits. |
| A-11 | JF-AC-09 sign | "Scaled to integer entries where possible" does not fix the sign. | Primitive integer vector with the free variable positive (null-space convention); tests compare against the fixture. |
| A-12 | Performance budget | "≤ 300 ms on a mid-range laptop" is not reproducible in CI. | Unit benchmark in Node, best of 3, < 300 ms. |
| A-13 | DET-AC-09 "animated transition" | Cannot be fully automated: a step with only a text change has nothing to animate. | e2e asserts animations exist for matrix-changing steps; the rest is manual (M-01, M-03). |

---

## 10. Traceability matrix (AC → test cases)

| AC | Test cases | Automated? |
|---|---|---|
| MUL-AC-01 | TC-MUL-01, 02, 13 | yes |
| MUL-AC-02 | TC-MUL-01, 14 | yes |
| MUL-AC-03 | TC-MUL-05, 06 | yes |
| MUL-AC-04 | TC-MUL-07 | yes (A-2) |
| MUL-AC-05 | TC-MUL-09, 10, 21 | yes + manual |
| MUL-AC-06 | TC-MUL-08 | yes |
| MUL-AC-07 | TC-MUL-03, 04 | yes |
| MUL-AC-08 | TC-MUL-11, 12 | yes |
| DET-AC-01 | TC-DET-01, 15, 18 | yes |
| DET-AC-02 | TC-DET-03, 04 | yes |
| DET-AC-03 | TC-DET-05, 06 | yes |
| DET-AC-04 | TC-DET-07, 08 | yes |
| DET-AC-05 | TC-DET-09, 10 | yes (A-1) |
| DET-AC-06 | TC-DET-11, 12 | yes |
| DET-AC-07 | TC-DET-13 | yes |
| DET-AC-08 | TC-DET-02 | yes |
| DET-AC-09 | TC-DET-16, 17, 24 | partly (A-13) |
| DET-AC-10 | TC-DET-14 | yes |
| CP-AC-01 | TC-CP-01, 11, 12, 17 | yes |
| CP-AC-02 | TC-CP-02 | yes |
| CP-AC-03 | TC-CP-03 | yes |
| CP-AC-04 | TC-CP-04, 05 | yes |
| CP-AC-05 | TC-CP-06 | yes |
| CP-AC-06 | TC-CP-07 | yes |
| CP-AC-07 | TC-CP-08 | yes |
| CP-AC-08 | TC-CP-09, 10 | yes |
| JF-AC-01 | TC-JF-01, 14, 20 | yes |
| JF-AC-02 | TC-JF-02 | yes |
| JF-AC-03 | TC-JF-03 | yes |
| JF-AC-04 | TC-JF-04 | yes (A-3) |
| JF-AC-05 | TC-JF-05 | yes |
| JF-AC-06 | TC-JF-06, 07 | yes (A-5) |
| JF-AC-07 | TC-JF-08, 09, 10 | yes (A-4) |
| JF-AC-08 | TC-JF-11 | yes |
| JF-AC-09 | TC-JF-12 | yes |
| JF-AC-10 | TC-JF-13 | yes |
| GS-AC-01 | TC-GS-01, 12 | yes |
| GS-AC-02 | TC-GS-02 | yes |
| GS-AC-03 | TC-GS-03 | yes (A-6) |
| GS-AC-04 | TC-GS-04, 11 | yes |
| GS-AC-05 | TC-GS-05 | yes |
| GS-AC-06 | TC-GS-06 | yes |
| GS-AC-07 | TC-GS-07 | yes |
| GS-AC-08 | TC-GS-08, 09, 17 | partly (animation quality is manual) |
| GS-AC-09 | TC-GS-10 | yes |
| UX-AC-01 | TC-UX-01 | yes |
| UX-AC-02 | TC-UX-02 | yes |
| UX-AC-03 | TC-UX-03, 04, TC-MUL-12, TC-DET-18 | yes |
| UX-AC-04 | TC-UX-05, TC-MUL-18, TC-DET-21, TC-CP-15, TC-JF-17, 18, TC-GS-15 | yes |
| UX-AC-05 | TC-UX-06, TC-MUL-16, TC-DET-16, TC-CP-14, TC-JF-16, TC-GS-14 | yes |
| UX-AC-06 | TC-UX-07 | yes |
| UX-AC-07 | TC-UX-08, TC-MUL-20, TC-DET-23, TC-CP-16, TC-JF-19, TC-GS-16 | yes |
| UX-AC-08 | TC-UX-09 | yes |
| UX-AC-09 | TC-UX-10, TC-MUL-19, TC-DET-22, TC-CP-16, TC-JF-19, TC-GS-16 | yes |
| UX-AC-10 | TC-UX-11 + every `validateSteps` case | yes |
| UX-AC-11 | TC-UX-12, TC-MUL-15, TC-DET-19, TC-CP-13, TC-JF-15, TC-GS-13 | yes (A-12) |
| UX-AC-12 | TC-UX-13 | yes |

**ACs without coverage: none.** Every AC has at least one automated test case. Two are only partly
automatable and also rely on the manual checklist: **DET-AC-09** (animated transition on every step)
and **GS-AC-08** (canvas animation quality).

Requirements with **no AC in the PRD** but covered here: UX-01 speeds (TC-UX-14), UX-03 paste / Random /
Clear / Identity (TC-UX-15), UX-07 Prev behaviour (TC-UX-20), UX-08 non-colour cue (M-05),
UX-12 errors (TC-UX-16), UX-13/14 landing, nav, theme (TC-UX-18), PRD §3.6 no console errors (TC-UX-19).
PRD §3.4 (usability: a student can explain each step) has no automated check and is out of scope for QA tests.

---

## 11. Test case counts

| Section | Cases | unit | unit + e2e | e2e | a11y | manual |
|---|---|---|---|---|---|---|
| Matrix multiplication | 21 | 12 | 3 | 5 | 0 | 1 |
| Determinant | 24 | 15 | 4 | 4 | 0 | 1 |
| Characteristic polynomial | 17 | 11 | 1 | 4 | 0 | 1 |
| Jordan / diagonalization | 20 | 12 | 4 | 3 | 0 | 1 |
| Gram–Schmidt | 17 | 10 | 2 | 4 | 0 | 1 |
| Common UX / a11y | 20 | 2 | 3 | 13 | 1 | 1 (manual + e2e) |
| **Total** | **119** | 62 | 17 | 33 | 1 | 6 |

Reference inputs: 13 MUL, 14 DET, 13 CP, 20 JF, 16 GS (76 total), all in `tests/fixtures/reference-cases.ts`.
