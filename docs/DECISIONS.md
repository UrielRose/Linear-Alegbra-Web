# Product Decision Log

Owner: Product Manager. These rulings are binding for implementation and QA. `docs/PRD.md` v1.1 reflects all of them.

Sources:
- **D-x:** Tech Lead conflict resolutions in `docs/ARCHITECTURE.md` §10.
- **A-x:** QA ambiguities in `docs/TEST_PLAN.md` §9.

Legend for the **Impact** column:
- **None:** matches what is already implemented or planned.
- **Code:** requires a change in the named area.
- **Docs/Test:** a wording or test change only.

## Tech Lead conflicts (D-1 … D-14)

| ID | Question | Decision | Rationale | Impact |
|---|---|---|---|---|
| D-1 | Size limits: PRD (5×5; GS k ≤ 5 with k > n allowed; Jordan ≤ 4; min 1×1) vs DESIGN (smaller). | **Confirmed: PRD.** | Exact arithmetic makes 5×5 cheap. k > n is a useful teaching case for dependence. | None |
| D-2 | Entry limit: 6 digits vs \|v\| ≤ 999 with 4 decimals. | **Confirmed: PRD**, applied to the reduced value. See A-10. | One simple rule. It keeps the display width bounded. | None |
| D-3 | URL state: hash or query string? | **Confirmed: both.** Inputs and options go in the query string, the step goes in `#step=N`. PRD UX-11 updated. | Changing step does not create history spam, and the link stays readable. | Docs |
| D-4 | Decimal approximations under radicals in GS? | **Confirmed: no decimals anywhere.** | This is a core product promise (UX-AC-10). | None |
| D-5 | Jordan chains: top-down or bottom-up? | **Confirmed: top-down** (PRD). | Bottom-up can fail when v₁ ∉ im N. | None |
| D-6 | Multiply size controls: independent or linked? | **Confirmed: independent.** | The mismatch case must be reachable (MUL-AC-03). | None |
| D-7 | Multiply granularity vs "show each product". | **Confirmed: both.** The `granularity` select and the `showProducts` checkbox (default on for results up to 3×3). Product sub-steps are not "entry steps" (see A-2). | Beginners get detail. Larger inputs stay short. | Docs |
| D-8 | Determinant default tab. | **Confirmed:** Row reduction is listed first and is the default. | Matches PRD. Works for every size up to 5×5. | None |
| D-9 | Speed options. | **Confirmed:** 0.5×/1×/1.5×/2×. PRD UX-01 updated. | A superset of the original options, at no cost. | Docs |
| D-10 | WCAG 2.1 AA or 2.2 AA? | **Confirmed: 2.2 AA.** The automated axe run **also includes the `wcag22aa` tag**. | 2.2 is the current standard. Its target-size rules matter on mobile. | **Code (tests):** add `wcag22aa` to the axe tags in the a11y spec (foundation / QA). |
| D-11 | When to show the CP → Jordan CTA. | **Confirmed:** whenever n ≤ 4. The Jordan page explains non-rational cases. | The non-rational message is itself instructive. | None |
| D-12 | Font family name "Inter Variable". | **Confirmed.** | Technical detail with no product impact. | None |
| D-13 | Dark tokens without JS, and the no-flash script. | **Confirmed.** | Correct theming before the first paint. | None |
| D-14 | Extra controls on screens under 480 px: overflow menu or a second row. | **Confirmed:** wrap onto a second row in v1. | Simpler, and touch and keyboard accessible. The menu can come later. | None |

## QA ambiguities (A-1 … A-13)

| ID | Question | Decision | Rationale | Impact |
|---|---|---|---|---|
| A-1 | Cofactor tie-break: lowest index or rows before columns? | **Any row beats any column.** Among rows, or among columns, the lowest index wins (as in `chooseExpansionLine`). | Matches the implementation and is deterministic. "Rows first" is the textbook habit. | None (PRD wording fixed) |
| A-2 | MUL-AC-04 step count when `showProducts` adds sub-steps. | **QA assumption accepted.** Count the m·p *entry* steps by group or ID. The total is m·p + 2 only with `showProducts` off. | Detail sub-steps are presentation, not new entries. | Docs/Test |
| A-3 | Already-diagonal input vs ascending order. | **Ascending wins.** P = I only when the diagonal is already ascending. Otherwise P is the sorting permutation. | Keeps one global ordering rule (JF-AC-04). | None (Jordan branch already does this) |
| A-4 | Non-rational residual of degree ≥ 4, for example (λ² − 2)². | Exact roots are given **only for degree-2 irreducible factors**. Other factors are shown without roots. The ℂ note appears **exactly when p is squarefree** (gcd(p, p′) = 1). For (λ² − 2)²: message, no ℂ note, ±√2 not required. | Factoring over ℚ beyond quadratics is out of scope. The squarefree test is exact and cheap. | None (Jordan branch uses `isSquareFree`). CP must follow the same rule. |
| A-5 | Should the rank table repeat the stable value? | Show r₁…r_m, where m is the first k with r_k = n − a(λ). **No repeat.** | The stabilising value is identified in the explanation text. | None (matches Jordan branch) |
| A-6 | GS: project onto un-rescaled or rescaled u? Which u is normalized? | **Projections use un-rescaled u's.** Rescaling to primitive integer vectors is **always shown** in step 4, after all u's are computed. **Normalization uses the rescaled integer u.** | Projection numbers match the hand method. Norms of integer vectors give the cleanest surds. | **Code: Gram–Schmidt** (not yet implemented, so implement it this way) |
| A-7 | GS zero vectors: projections? label? discarded list? | A zero input gets **"zero vector, skipped"** with no projection steps, and is listed as discarded. A non-zero dependent vector gets "linearly dependent, skipped". | Projecting the zero vector teaches nothing. Separate labels explain the different causes. | **Code: Gram–Schmidt** (implement) |
| A-8 | Animation timing: PRD 300–800 ms vs DESIGN 400–600 ms (compound ≤ 900 ms). | Hard limit for a single transition: 300–800 ms. Design target: 400–600 ms. A compound transition is ≤ 900 ms. QA severity per A-8 accepted. | Reconciles both documents without rework. | Docs |
| A-9 | 2×2 on the row-reduction tab. | **Both methods show only the ad − bc step for 2×2.** No elimination steps. | Matches the determinant branch. The explanation already links ad − bc to row reduction. | None |
| A-10 | 6-digit limit: typed text or reduced value? | **Reduced value.** Reject if the reduced numerator or denominator has more than 6 digits (`0.0000001` is rejected, `2/4` is fine). | One unambiguous rule, consistent with D-2. | None (`parseEntry` already checks the reduced value) |
| A-11 | Eigenvector sign. | Primitive integer vector: the null-space basis vector (free variable = 1) multiplied by a **positive** scale factor, so the free variable stays positive. | Deterministic and matches the null-space convention. | None (matches `primitiveTogether`) |
| A-12 | How to measure the performance budget. | Node unit benchmark, best of 3 runs, < 300 ms for the largest supported input per feature. | Reproducible in CI. | Test |
| A-13 | Automating "animated transition on every step". | e2e checks that every **matrix-changing** step animates. Steps that change only text need no animation. Quality is checked manually (M-01, M-03). | Not all steps change visuals. | Docs/Test (DET-AC-09 reworded) |
