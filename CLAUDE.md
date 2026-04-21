# Data Cleaning Studio

An in-browser, static-deployable interactive data-cleaning and exploration tool for academic/research use. All computation happens client-side via DuckDB-WASM; no data ever leaves the user's machine. Deployable to GitHub Pages.

---

## North Star

> Every user action produces a **recipe step**. The current table is always `replay(raw, recipe)`. This gives us undo/redo, reproducibility, and one-click export to R / Python / SQL — for free.

If a feature can't be expressed as a recipe step, reconsider it before adding it.

---

## Core Principles

1. **Client-only.** No backend. No network calls for data. Static bundle on GitHub Pages.
2. **Single source of truth is the recipe.** UI state reflects recipe + selection. Never mutate tables directly from components.
3. **Every step is reversible and editable.** Steps can be toggled, reordered, re-parameterized, removed.
4. **Reproducibility is a feature, not a footnote.** Recipe export to dplyr/tidyr, pandas, and SQL is a v1 deliverable.
5. **Performance budget.** First paint < 1.5 s on mid-range laptop. DuckDB loaded lazily on first data import. Smooth interaction with 1M-row tables.
6. **Types everywhere.** No `any`. Runtime validation on all external inputs (file parsing, URL params, OPFS reads) via `zod`.

---

## Tech Stack

| Layer | Choice | Why |
|---|---|---|
| Build | Vite 5 + TypeScript 5 | Fast, first-class GitHub Pages support via `base` option |
| UI | React 18 | Ecosystem, Suspense for lazy engine load |
| Styling | Tailwind CSS + shadcn/ui (Radix primitives) | Accessible, composable, not generic |
| Data engine | DuckDB-WASM | Full SQL, window fns, joins, Parquet/CSV/Arrow native, millions of rows in-browser |
| Data interchange | Apache Arrow | Zero-copy between DuckDB and plots |
| Grid | TanStack Table (headless, virtualized) | 100k+ visible rows smoothly |
| Plots | Observable Plot (primary) + D3 for beeswarm & UpSet | Terse, composable, good defaults |
| File parsing | DuckDB for CSV/Parquet; SheetJS for XLSX; PapaParse for streaming edge cases | Cover all common academic formats |
| State | Zustand (global) + React Query-style cache for query results | Simple, no boilerplate |
| Validation | zod | Type-safe parsing of untrusted input |
| Persistence | OPFS (Origin Private File System) | Reload session with data intact, no uploads |
| Workers | Comlink over native Worker | Keep main thread UI-only |
| Testing | Vitest (unit) + Playwright (e2e) | Standard |

---

## Architecture

```
┌─────────────── Main thread (React) ───────────────┐
│  UI components read recipe + query cached results │
│  User actions → append/edit RecipeStep            │
└──────────────────────┬────────────────────────────┘
                       │ Comlink RPC
┌──────────────────────▼────────────────────────────┐
│  Worker: Engine                                   │
│  - DuckDB-WASM instance                           │
│  - loads raw tables from files/OPFS               │
│  - compiles each RecipeStep → SQL                 │
│  - maintains named views: raw_<id>, current_<id>  │
│  - returns Arrow IPC buffers                      │
└───────────────────────────────────────────────────┘
```

**Key insight:** every recipe step for a single table compiles to a CTE or view. Joins compile to a new table derived from two or more existing pipelines. The final `current` for any dataset is just the last view in its pipeline.

---

## Repository Structure

```
data-cleaning-studio/
├── CLAUDE.md
├── README.md
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
├── tailwind.config.ts
├── postcss.config.js
├── .github/
│   └── workflows/
│       └── deploy.yml         # build + push to gh-pages
├── public/
│   └── duckdb-wasm/           # vendored wasm assets (copied at build)
└── src/
    ├── main.tsx
    ├── App.tsx
    ├── app/
    │   ├── layout/            # 3-pane shell, tabs, command bar
    │   └── routes.tsx
    ├── components/
    │   ├── ui/                # shadcn-generated primitives
    │   └── shared/            # StatPill, TypeIcon, MissingSparkline, etc.
    ├── features/
    │   ├── import/            # file drop, URL import, type inference UI
    │   ├── grid/              # TanStack Table virtualized grid
    │   ├── schema/            # rename (single + bulk regex), retype, reorder
    │   ├── derive/            # expression builder + no-code patterns
    │   ├── transform/         # log, z, box-cox, winsor, RINT, ...
    │   ├── filter/            # stackable filter chips
    │   ├── missingness/       # matrix, co-occurrence, UpSet, imputation
    │   ├── distributions/     # hist, density, violin, rug, swarm, qq, ridge
    │   ├── outliers/          # IQR/z/MAD, flag not drop by default
    │   ├── duplicates/        # key-based dedup
    │   ├── join/              # multi-dataset joins + unions
    │   ├── recipe/            # timeline UI, step editor, export codegen
    │   └── export/            # csv/parquet/xlsx + recipe as R/py/sql
    ├── engine/
    │   ├── worker.ts          # Comlink-exposed API
    │   ├── duckdb.ts          # instance bootstrap, table registry
    │   ├── recipe/
    │   │   ├── types.ts       # RecipeStep discriminated union
    │   │   ├── compile.ts     # step → SQL
    │   │   ├── execute.ts     # pipeline runner
    │   │   └── codegen/
    │   │       ├── r.ts       # → dplyr/tidyr
    │   │       ├── python.ts  # → pandas
    │   │       └── sql.ts     # → portable SQL
    │   ├── stats/             # summary, quantiles, KDE bandwidth, etc.
    │   └── types.ts           # ColumnType, Schema, DatasetId, ...
    ├── lib/
    │   ├── plots/             # Observable Plot wrappers (one file per plot)
    │   ├── arrow/             # Arrow table helpers
    │   └── utils/
    ├── store/
    │   ├── datasets.ts        # Zustand: datasets + recipes
    │   ├── selection.ts       # active dataset/column/step
    │   └── session.ts         # OPFS persistence
    └── styles/
        └── globals.css
```

---

## Core Types (authoritative; keep `engine/types.ts` and `engine/recipe/types.ts` aligned)

```ts
// Column types exposed to the user
type ColumnType =
  | 'integer' | 'double' | 'boolean'
  | 'string' | 'categorical'          // categorical has ordered levels
  | 'date' | 'datetime' | 'time';

interface ColumnSchema {
  name: string;
  type: ColumnType;
  levels?: string[];                  // for categorical
  nullable: boolean;
}

type DatasetId = string;              // nanoid

interface Dataset {
  id: DatasetId;
  name: string;
  source: { kind: 'file'; filename: string } | { kind: 'derived' };
  rawSchema: ColumnSchema[];
  currentSchema: ColumnSchema[];      // after recipe
  rowCount: number;
}

// Every mutation is one of these
type RecipeStep =
  | { kind: 'import'; datasetId: DatasetId; /* parsing opts */ }
  | { kind: 'rename'; datasetId: DatasetId; map: Record<string, string> }
  | { kind: 'bulkRename'; datasetId: DatasetId; pattern: string; replacement: string; regex: boolean; scope: 'all'|'selected'; columns?: string[] }
  | { kind: 'retype'; datasetId: DatasetId; column: string; to: ColumnType; format?: string }
  | { kind: 'setLevels'; datasetId: DatasetId; column: string; levels: string[]; ordered: boolean }
  | { kind: 'drop'; datasetId: DatasetId; columns: string[] }
  | { kind: 'select'; datasetId: DatasetId; columns: string[] }
  | { kind: 'reorder'; datasetId: DatasetId; order: string[] }
  | { kind: 'filter'; datasetId: DatasetId; expr: string }          // SQL WHERE fragment
  | { kind: 'sort'; datasetId: DatasetId; by: { column: string; desc: boolean }[] }
  | { kind: 'derive'; datasetId: DatasetId; newColumn: string; expr: string; type?: ColumnType }
  | { kind: 'transform'; datasetId: DatasetId; column: string; op: TransformOp; params?: Record<string, unknown>; target: 'new'|'overwrite'; newName?: string }
  | { kind: 'impute'; datasetId: DatasetId; column: string; strategy: ImputeStrategy; params?: Record<string, unknown> }
  | { kind: 'bin'; datasetId: DatasetId; column: string; method: 'quantile'|'equalwidth'|'custom'; k?: number; breaks?: number[]; newColumn: string }
  | { kind: 'dropDuplicates'; datasetId: DatasetId; keys: string[]; keep: 'first'|'last' }
  | { kind: 'dropMissing'; datasetId: DatasetId; columns?: string[]; how: 'any'|'all' }
  | { kind: 'flagOutliers'; datasetId: DatasetId; column: string; rule: 'iqr'|'z'|'mad'; threshold: number; newColumn: string }
  | { kind: 'join'; outputId: DatasetId; left: DatasetId; right: DatasetId; how: 'inner'|'left'|'right'|'full'|'semi'|'anti'|'cross'; on: { left: string; right: string }[]; suffix?: [string, string] }
  | { kind: 'union'; outputId: DatasetId; inputs: DatasetId[]; strict: boolean }  // strict = require same schema
  | { kind: 'pivotLonger'; datasetId: DatasetId; columns: string[]; namesTo: string; valuesTo: string }
  | { kind: 'pivotWider'; datasetId: DatasetId; namesFrom: string; valuesFrom: string };

type TransformOp =
  | 'log' | 'log1p' | 'log10' | 'sqrt' | 'square' | 'reciprocal'
  | 'zscore' | 'minmax' | 'robust'
  | 'winsorize' | 'boxcox' | 'yeojohnson' | 'rankINT'
  | 'abs' | 'sign' | 'round';

type ImputeStrategy =
  | 'dropRow' | 'constant' | 'mean' | 'median' | 'mode'
  | 'ffill' | 'bfill' | 'groupMedian' | 'groupMean';

interface Recipe {
  version: 1;
  steps: RecipeStep[];
  enabled: boolean[];                 // same length as steps
}
```

Recipes are JSON-serializable — that's the whole OPFS persistence story and also the shape of what's exported/imported.

---

## Feature Specs

### Import
- Drag-drop + file picker + "paste URL" (fetched via `fetch`, same-origin or CORS-enabled only).
- Accept: `.csv .tsv .txt .json .ndjson .parquet .xlsx .arrow`.
- Auto-detect delimiter, header row, quote char, encoding. Always show inference results with per-column overrides before committing.
- Large CSVs: use DuckDB's `read_csv_auto` with `sample_size` tuned; fall back to PapaParse streaming only if DuckDB fails.

### Schema editor
- Inline rename in grid header.
- Bulk rename modal: find/replace (literal or regex), case converters (snake/camel/kebab/Title), trim, prefix/suffix add/remove. Preview diff before apply.
- Retype with format string for dates. Flag unparseable values and let user choose: coerce to null, keep as string, abort.
- Categorical editor: reorder levels by drag, mark ordered, rename levels (becomes a `renameLevel` step).

### Derive columns
- No-code patterns (each generates a `derive` step with the right `expr`):
  - Arithmetic between two columns
  - If/else (condition builder)
  - Bin numeric (quantile / equal-width / custom breaks)
  - Extract date part (year/month/day/dow/week/quarter/hour)
  - String: split on delimiter, regex extract, concat, length, case
  - One-hot (creates multiple columns via a compound step)
  - Rank (with tie-breaking option)
- Free-form: SQL expression textarea with live validation against current schema.

### Transformations
All applied column-wise. Each preview shows before/after histograms side-by-side.
- `log, log1p, log10, sqrt, square, reciprocal`
- `zscore, minmax, robust` (median/IQR)
- `winsorize` (user p-low/p-high, default 1/99)
- `boxcox, yeojohnson` (lambda auto-estimated via MLE; expose lambda to user)
- `rankINT` — rank-based inverse normal transform
- Default target is new column named `<col>_<op>`; toggle to overwrite.

### Missingness panel
- Per-column count & % with sparkline bar.
- **Matrix**: rows × cols heatmap (sampled if > 10k rows).
- **Co-occurrence**: which columns go missing together (phi coefficient heatmap).
- **UpSet**: top-N missing patterns. Custom D3 implementation.
- Imputation actions on a column: drop row, drop column, constant, mean, median, mode, ffill/bfill (requires sort), group-wise mean/median.

### Distributions panel
Column picker (one or more numeric; for one-column plots show all, for multi-column ridgeline/small-multiples).
- **Single numeric**: histogram (bins: auto = Freedman–Diaconis, or manual), KDE density, violin, box, strip+rug, beeswarm, ECDF, QQ (normal default; uniform/exponential alt).
- **Many numeric**: ridgeline (per-row scaled), small-multiples of any of the above.
- **Single categorical**: bar, Cleveland dot.
- **Two numeric**: scatter + marginals, hexbin / 2D density.
- **Numeric × categorical**: grouped violin/box/swarm.
- **Two categorical**: mosaic, heatmap of counts.

All plots are Observable Plot except beeswarm (d3-force) and UpSet (custom D3).

### Outliers & duplicates
- IQR (`k * IQR`), z-score, MAD rules produce a `flagOutliers` step that adds a boolean column — **never deletes rows by default**.
- Duplicate detection by selected key columns; shows count and lets user drop first/last/all-but-one.

### Filters
- Stackable chips in a filter bar. Each chip = one `filter` step, editable inline.
- Quick filters from column header menu (e.g. "equals this value", "between…").

### Multi-dataset & joins
- Sidebar shows all loaded datasets; each has its own recipe timeline.
- "New from join" action: pick left + right, join type (inner/left/right/full/semi/anti/cross), add one or more key pairs, optional suffix. Creates a new derived dataset with its own recipe that starts with the `join` step.
- "New from union": pick 2+ datasets, strict (require identical schema) or permissive (union by name, fill missing with null). Creates a `union` step.
- Joined/unioned datasets are first-class: you can further transform them, join them again, export them.

### Recipe timeline
- Horizontal strip at bottom of workspace.
- Each step: icon, short label ("Rename 3 cols", "Winsorize price @ 1/99"), enabled toggle, click to open editor in right panel.
- Drag to reorder (with validity check — can't move a step before its dependencies).
- Branching not in v1: one linear recipe per dataset.

### Export
- Data: CSV, TSV, Parquet, XLSX, JSON, NDJSON, Arrow IPC.
- Recipe as JSON (round-trips).
- Recipe as **R** (`dplyr` + `tidyr`), **Python** (`pandas`), **SQL** (portable enough for DuckDB/Postgres; note dialect at top of file).
- Download button + copy-to-clipboard.

---

## Engine contract (Comlink-exposed)

```ts
interface Engine {
  init(): Promise<void>;                                  // lazy DuckDB boot
  importFile(file: File, opts: ImportOpts): Promise<Dataset>;
  importUrl(url: string, opts: ImportOpts): Promise<Dataset>;
  applyStep(step: RecipeStep): Promise<void>;             // append + execute
  replaceRecipe(datasetId: DatasetId, recipe: Recipe): Promise<void>;
  query(datasetId: DatasetId, sql: string): Promise<ArrowIPC>;
  summary(datasetId: DatasetId, column?: string): Promise<Summary>;
  distribution(datasetId: DatasetId, column: string, opts: DistOpts): Promise<DistResult>;
  missingness(datasetId: DatasetId): Promise<MissingReport>;
  exportData(datasetId: DatasetId, format: ExportFormat): Promise<Blob>;
}
```

All query results returned as Arrow IPC `Uint8Array`; main thread wraps in `arrow.Table` for zero-copy to plots.

---

## Conventions

- **No `any`.** Use `unknown` + narrowing.
- **No global mutable state outside Zustand stores and the worker.**
- **Components are presentational.** Business logic lives in `engine/` or store selectors.
- **One plot per file** in `lib/plots/`, exporting a pure function `(data, opts) => SVGElement | HTMLElement`.
- **Tailwind only** for styling. No CSS modules, no styled-components. Tokens in `tailwind.config.ts`.
- **Accessibility:** Radix primitives for all interactive non-trivial UI. Keyboard shortcuts published in a `?` overlay.
- **Dark mode:** Tailwind `dark:` variant, toggle persisted in OPFS.
- **Commits:** Conventional Commits. One feature module per PR when possible.
- **Formatting:** Prettier + ESLint (typescript-eslint strict). Husky pre-commit for both.

---

## Performance Rules

- **Never** hold a full table in React state. The grid reads windowed Arrow slices via a query.
- Debounce recipe edits (150 ms) before re-executing the pipeline.
- Memoize compiled SQL per-step; invalidate only downstream of an edited step.
- Worker returns **Arrow buffers**, not JSON. Plots consume Arrow directly.
- Histograms/densities computed in DuckDB (bin + count), not in JS. JS only renders.
- Use `Plot.binX`/`Plot.density` sparingly — prefer pre-aggregated data for >100k rows.

---

## Implementation Phases

### v0.1 — Single-dataset MVP
Import CSV → grid → rename (single + bulk) → retype → basic transforms (log, z, minmax, winsorize) → histogram + density + violin → filter → CSV export → recipe JSON export.

### v0.2 — Distributions & missingness
Ridgeline, QQ, beeswarm, ECDF, box, rug, strip, hexbin. Missingness matrix + co-occurrence + UpSet. Imputation strategies. Outlier flagging. Duplicates.

### v0.3 — Multi-dataset & codegen
Multiple datasets side-by-side. Joins (all types). Unions. Pivot longer/wider. Recipe export to R (dplyr) and Python (pandas) and SQL.

### v0.4 — Polish & persistence
OPFS session save/load. Parquet/XLSX import. Arrow export. Command palette (Cmd-K). Keyboard shortcuts. Dark mode. URL-sharable view state (not data).

### v0.5 — Stretch
Expression autocomplete with schema awareness. Saved transform presets. Column lineage graph. Join diagnostics (key cardinality, unmatched keys).

---

## Deployment

- `vite.config.ts` sets `base: '/data-cleaning-studio/'` (match repo name).
- GitHub Action (`.github/workflows/deploy.yml`) on push to `main`:
  1. `npm ci`
  2. `npm run build`
  3. `peaceiris/actions-gh-pages` → push `dist` to `gh-pages` branch.
- Repo Settings → Pages → source = `gh-pages` branch, root.
- DuckDB-WASM assets copied to `dist/duckdb-wasm/` and loaded lazily via dynamic import on first data operation. Do **not** bundle into main chunk.
- Initial JS bundle target: < 250 KB gzipped (excluding DuckDB).

---

## Testing

- **Unit (Vitest):** recipe compile, codegen backends (snapshot tests), stats helpers. Every `RecipeStep` kind needs at least one compile test and one codegen test per backend.
- **Integration:** spin up DuckDB-WASM in Node (yes, it works), run full pipelines on fixture CSVs, assert Arrow results.
- **E2E (Playwright):** import a fixture → apply a recipe via UI → export → assert CSV content. Run in CI against built bundle.
- **Golden datasets:** include 3 small fixtures in `test/fixtures/` — `iris.csv`, `gapminder-subset.csv`, `missingness-demo.csv`.

---

## Out of Scope (for now)

- Server-side anything.
- Auth / accounts / sharing with data.
- Collaborative editing.
- ML model training (this is a *cleaning* tool; feature engineering stops at the transforms above).
- Python/R kernel in browser (Pyodide/WebR) — nice idea, deferred. The codegen export is the escape hatch.

---

## Notes to Future Claude

- When adding a new `RecipeStep` variant: add to the union in `engine/recipe/types.ts`, add a compiler case in `compile.ts`, add codegen cases in all three backends, add a UI affordance, add tests. Don't skip backends — partial support is worse than none.
- Prefer pushing work into DuckDB SQL over writing JS. If you're about to write a loop over rows in JS, stop and write a query.
- Observable Plot first; drop to raw D3 only when Plot can't express it (beeswarm, UpSet, interactive brushing).
- Keep the recipe JSON schema stable. If you must change it, bump `version` and write a migration.
