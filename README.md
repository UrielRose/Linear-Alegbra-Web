# Linear Algebra Visualized

An interactive website that visualizes core linear algebra processes step by step, with exact
arithmetic (fractions and surds, never floating point).

See `Instructions.md` for the project brief and `docs/` for product (`PRD.md`), design
(`DESIGN.md`) and technical (`ARCHITECTURE.md`) plans.

## Development

Requires Node 20+.

```bash
npm install
npx playwright install chromium   # once, for system tests
npm run dev                       # http://localhost:5173
```

| Script | What it does |
|---|---|
| `npm run dev` | Vite dev server |
| `npm run build` | Static multi-page build into `dist/` |
| `npm run preview` | Serve `dist/` |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` (strict) |
| `npm test` | Vitest unit tests |
| `npm run test:e2e` | Playwright system tests (builds with the demo page) |

The Step Viewer reference demo (`demo.html`) is built only with `LA_DEMO=1`
(`LA_DEMO=1 npm run dev`, then open `/demo.html`).
