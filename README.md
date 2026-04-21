# Data Cleaning Studio

An in-browser, static-deployable data cleaning and exploration tool. All computation happens client-side via [DuckDB-WASM](https://duckdb.org/docs/api/wasm/overview) — no data leaves your machine. Intended for academic and research workflows where reproducibility matters.

## Quick start

```bash
npm install
npm run dev
```

Open <http://localhost:5173>.

## Key ideas

- **Everything is a recipe.** The current table is always `replay(raw, recipe)`. Undo, redo, reordering, and reproducibility all fall out.
- **Client-only.** Zero backend. Deployable as a static bundle to GitHub Pages.
- **Code export.** Any recipe round-trips to R (dplyr/tidyr), Python (pandas), or SQL. The exported code is the escape hatch when you outgrow the tool.
- **Performance budget.** DuckDB loads lazily on first import. Tables stay in Arrow land; React only receives windowed slices.

## Scripts

- `npm run dev` — Vite dev server
- `npm run build` — type check + production bundle
- `npm run preview` — serve the built bundle
- `npm test` — Vitest unit tests (recipe compile, codegen, stats)
- `npm run test:e2e` — Playwright smoke test against the built preview
- `npm run lint` / `npm run format` — ESLint and Prettier

## Feature map

| Area | Where |
|------|------|
| Import (CSV/TSV/Parquet/Arrow/JSON/NDJSON/XLSX) | `src/features/import/`, `src/engine/worker.ts` |
| Virtualized grid | `src/features/grid/` |
| Schema + bulk rename | `src/features/schema/` |
| Derive (expression + no-code) | `src/features/derive/` |
| Transforms (log, z, minmax, winsor, Box-Cox, Yeo-Johnson, RankINT, …) | `src/features/transform/` |
| Filter bar | `src/features/filter/` |
| Distributions (hist, KDE, ECDF, QQ, box, violin, beeswarm, bar) | `src/features/distributions/` + `src/lib/plots/` |
| Missingness (matrix, co-occurrence, UpSet, imputation) | `src/features/missingness/` |
| Outliers (IQR / z / MAD, flag-only by default) | `src/features/outliers/` |
| Duplicates | `src/features/duplicates/` |
| Joins + unions + pivot | `src/features/join/`, `src/engine/recipe/compile.ts` |
| Recipe timeline + editor | `src/features/recipe/` |
| Export data + codegen (R / Python / SQL) | `src/features/export/`, `src/engine/recipe/codegen/` |

## Architecture

```
Main thread (React)                Worker (Comlink + DuckDB-WASM)
─────────────────────              ────────────────────────────────
UI components read recipe  ──RPC──►  per enabled step, compile → SQL
and selection, dispatch            create/replace views:
RecipeSteps into the store.          raw_<id>  (bound to file)
                                     v_<id>_N  (one per step)
                                     current_<id>  (always = latest)
UI reads Arrow buffers ←──────────  query returns Arrow IPC
```

Every `RecipeStep` variant has a compiler case in `src/engine/recipe/compile.ts` and a codegen case for each backend. See `CLAUDE.md` for the authoritative spec.

## Deploying to GitHub Pages

1. Push to `main`. The workflow in `.github/workflows/deploy.yml` builds and deploys via GitHub Pages.
2. Repo → Settings → Pages → Source = "GitHub Actions".
3. The Vite `base` is set to `/data-cleaning-studio/` in `vite.config.ts`. Match this to your repo name.

## Extending

When adding a new `RecipeStep`:

1. Add the variant to the discriminated union in [src/engine/recipe/types.ts](src/engine/recipe/types.ts).
2. Add a `case` to [src/engine/recipe/compile.ts](src/engine/recipe/compile.ts).
3. Add a `case` to all three codegen backends in [src/engine/recipe/codegen/](src/engine/recipe/codegen/).
4. Expose a UI affordance under `src/features/…`.
5. Add a compile + codegen test.

Partial backend support is worse than none. Keep all three backends in sync or don't ship the step.

## Fixtures

Small CSVs live in `test/fixtures/` — `iris.csv`, `gapminder-subset.csv`, and `missingness-demo.csv`.

## License

MIT.
