import * as Comlink from 'comlink';
import * as arrow from 'apache-arrow';
import Papa from 'papaparse';
import { safeId as nanoid } from '@/lib/utils/ids';
import { getConn, getDB } from './duckdb';
import type {
  ArrowIPC,
  ColumnSchema,
  ColumnType,
  Dataset,
  DatasetId,
  DistOpts,
  DistResult,
  ExportFormat,
  ImportOpts,
  MissingReport,
  Summary,
} from './types';
import { baseViewName, compileRecipe, currentViewName } from './recipe/execute';
import type { Recipe, RecipeStep } from './recipe/types';
import { quoteIdent, quoteLit } from './recipe/sqlUtils';

type DatasetMeta = {
  dataset: Dataset;
  /** stable arrow-land schema captured at import time */
};

const datasets = new Map<DatasetId, DatasetMeta>();
let recipe: Recipe = { version: 1, steps: [], enabled: [] };

async function run(sql: string): Promise<arrow.Table> {
  const conn = await getConn();
  return conn.query(sql);
}

async function arrowIpc(sql: string): Promise<Uint8Array> {
  const t = await run(sql);
  // `@apache-arrow` serializes to IPC stream via tableToIPC.
  return arrow.tableToIPC(t, 'stream');
}

function arrowTypeToColumnType(type: arrow.DataType): ColumnType {
  if (arrow.DataType.isInt(type) || arrow.DataType.isDecimal(type)) return 'integer';
  if (arrow.DataType.isFloat(type)) return 'double';
  if (arrow.DataType.isBool(type)) return 'boolean';
  if (arrow.DataType.isDate(type)) return 'date';
  if (arrow.DataType.isTimestamp(type)) return 'datetime';
  if (arrow.DataType.isTime(type)) return 'time';
  return 'string';
}

function schemaFromTable(t: arrow.Table): ColumnSchema[] {
  return t.schema.fields.map((f) => ({
    name: f.name,
    type: arrowTypeToColumnType(f.type),
    nullable: f.nullable,
  }));
}

async function materializeSchemaFor(id: DatasetId): Promise<ColumnSchema[]> {
  const t = await run(`SELECT * FROM ${quoteIdent(currentViewName(id))} LIMIT 0`);
  return schemaFromTable(t);
}

async function registerFile(filename: string, buffer: Uint8Array): Promise<void> {
  const db = await getDB();
  await db.registerFileBuffer(filename, buffer);
}

function detectFormat(filename: string, opts?: ImportOpts): NonNullable<ImportOpts['format']> {
  if (opts?.format && opts.format !== 'auto') return opts.format;
  const lower = filename.toLowerCase();
  if (lower.endsWith('.parquet')) return 'parquet';
  if (lower.endsWith('.tsv')) return 'tsv';
  if (lower.endsWith('.ndjson') || lower.endsWith('.jsonl')) return 'ndjson';
  if (lower.endsWith('.json')) return 'json';
  if (lower.endsWith('.arrow') || lower.endsWith('.feather')) return 'arrow';
  if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) return 'xlsx';
  return 'csv';
}

async function createRawView(id: DatasetId, filename: string, opts: ImportOpts): Promise<void> {
  const fmt = detectFormat(filename, opts);
  const view = baseViewName(id);
  const path = quoteLit(filename);
  let select: string;
  if (fmt === 'parquet') {
    select = `SELECT * FROM read_parquet(${path})`;
  } else if (fmt === 'arrow') {
    select = `SELECT * FROM read_arrow(${path})`;
  } else if (fmt === 'json') {
    select = `SELECT * FROM read_json_auto(${path})`;
  } else if (fmt === 'ndjson') {
    select = `SELECT * FROM read_json_auto(${path}, format='newline_delimited')`;
  } else {
    // csv / tsv — generous defaults for messy real-world files.
    // Default to all_varchar=true so type-coercion never silently nulls cells
    // (e.g. Qualtrics exports whose early rows are descriptive strings that
    // would otherwise fail to parse as INTEGER/TIMESTAMP). Users can retype
    // specific columns via the Schema panel.
    const parts: string[] = [path, 'auto_detect=true'];
    if (opts.delimiter) parts.push(`delim=${quoteLit(opts.delimiter)}`);
    else if (fmt === 'tsv') parts.push(`delim='\t'`);
    if (opts.header !== undefined) parts.push(`header=${opts.header ? 'true' : 'false'}`);
    if (opts.quote) parts.push(`quote=${quoteLit(opts.quote)}`);
    const nullStrings = opts.nullStrings ?? ['', 'NA', 'N/A', 'NULL', 'null', 'NaN', '#N/A'];
    parts.push(`nullstr=[${nullStrings.map(quoteLit).join(', ')}]`);
    parts.push(`sample_size=${opts.sampleSize ?? -1}`);
    parts.push('ignore_errors=true');
    parts.push('null_padding=true');
    parts.push('strict_mode=false');
    parts.push('max_line_size=10000000');
    parts.push('parallel=false');
    parts.push('all_varchar=true');
    select = `SELECT * FROM read_csv_auto(${parts.join(', ')})`;
  }
  // Materialize as a TABLE (not a VIEW) so every downstream query doesn't
  // re-parse the CSV and so row order is stable across queries.
  await run(`DROP TABLE IF EXISTS ${quoteIdent(view)}`);
  await run(`DROP VIEW IF EXISTS ${quoteIdent(view)}`);
  await run(`CREATE TABLE ${quoteIdent(view)} AS ${select}`);
}

/**
 * Fallback for files that defeat DuckDB's CSV sniffer (e.g., Qualtrics exports
 * with nested quotes). Parses with PapaParse and re-registers the result as a
 * normalized CSV (strict commas, standard quoting) that DuckDB can reliably read.
 */
async function createRawViewViaPapaFallback(
  id: DatasetId,
  filename: string,
  originalBuf: Uint8Array,
): Promise<void> {
  const text = new TextDecoder('utf-8', { fatal: false }).decode(originalBuf);
  const parsed = Papa.parse<string[]>(text, {
    skipEmptyLines: false,
    dynamicTyping: false,
  });
  const rows = (parsed as { data: string[][] }).data;
  if (!rows.length) throw new Error('File is empty');
  // First row = headers; de-duplicate; fill missing with col_N.
  const rawHeader = rows[0]!;
  const maxCols = rows.reduce((m, r) => Math.max(m, r.length), rawHeader.length);
  const seen = new Set<string>();
  const header: string[] = [];
  for (let i = 0; i < maxCols; i++) {
    let h = (rawHeader[i] ?? `col_${i + 1}`).trim() || `col_${i + 1}`;
    let suffix = 1;
    const base = h;
    while (seen.has(h)) h = `${base}_${suffix++}`;
    seen.add(h);
    header.push(h);
  }
  const body = rows.slice(1).map((r) => {
    const padded = new Array<string>(maxCols);
    for (let i = 0; i < maxCols; i++) padded[i] = r[i] ?? '';
    return padded;
  });
  const csv = Papa.unparse({ fields: header, data: body }, { quotes: true, newline: '\n' });
  const db = await getDB();
  const safe = filename + '.normalized.csv';
  try {
    await db.dropFile(safe);
  } catch {
    /* noop */
  }
  await db.registerFileBuffer(safe, new TextEncoder().encode(csv));
  const baseName = baseViewName(id);
  await run(`DROP TABLE IF EXISTS ${quoteIdent(baseName)}`);
  await run(`DROP VIEW IF EXISTS ${quoteIdent(baseName)}`);
  await run(
    `CREATE TABLE ${quoteIdent(baseName)} AS SELECT * FROM read_csv(${quoteLit(safe)}, header=true, delim=',', quote='"', escape='"', ignore_errors=true, null_padding=true, strict_mode=false, max_line_size=10000000, all_varchar=true, nullstr=['', 'NA', 'N/A', 'NULL', 'null', 'NaN', '#N/A'])`,
  );
}

async function recompileAll(): Promise<void> {
  const rawSchemas = new Map<DatasetId, ColumnSchema[]>();
  for (const [id, m] of datasets) rawSchemas.set(id, m.dataset.rawSchema);
  const pipelines = compileRecipe(recipe, rawSchemas);

  // Seed `current_<id>` = raw for any dataset with no pipeline step.
  const touched = new Set<DatasetId>();
  for (const p of pipelines) {
    for (const v of p.views) {
      await run(`CREATE OR REPLACE VIEW ${quoteIdent(v.name)} AS ${v.sql}`);
    }
    touched.add(p.target);
    const schema = p.finalSchema;
    const meta = datasets.get(p.target);
    if (meta) meta.dataset.currentSchema = schema;
  }
  for (const [id, meta] of datasets) {
    if (touched.has(id)) continue;
    await run(
      `CREATE OR REPLACE VIEW ${quoteIdent(currentViewName(id))} AS SELECT * FROM ${quoteIdent(baseViewName(id))}`,
    );
    meta.dataset.currentSchema = meta.dataset.rawSchema;
  }

  // Update row counts.
  for (const [id, meta] of datasets) {
    const t = await run(`SELECT count(*)::BIGINT AS n FROM ${quoteIdent(currentViewName(id))}`);
    const n = Number(t.getChild('n')?.get(0) ?? 0);
    meta.dataset.rowCount = n;
  }
}

const api = {
  async init(): Promise<void> {
    await getConn();
  },

  async importFile(file: File, opts: ImportOpts = {}): Promise<Dataset> {
    const buf = new Uint8Array(await file.arrayBuffer());
    const id = nanoid(10);
    // DuckDB-WASM's virtual FS dislikes unusual characters; re-register under a safe name.
    const safeName = `${id}_${file.name.replace(/[^a-zA-Z0-9._-]+/g, '_')}`;
    const filename = safeName;
    await registerFile(filename, buf);
    try {
      await createRawView(id, filename, opts);
      // Touch the view so sniff errors surface now (not during recompileAll).
      await run(`SELECT * FROM ${quoteIdent(baseViewName(id))} LIMIT 1`);
    } catch (err) {
      const fmt = detectFormat(filename, opts);
      if (fmt === 'csv' || fmt === 'tsv') {
        // Messy file — fall back to PapaParse, re-emit as a clean CSV.
        await createRawViewViaPapaFallback(id, filename, buf);
      } else {
        throw err;
      }
    }
    const rawSchema = await (async () => {
      const t = await run(`SELECT * FROM ${quoteIdent(baseViewName(id))} LIMIT 0`);
      return schemaFromTable(t);
    })();
    const countTable = await run(`SELECT count(*)::BIGINT AS n FROM ${quoteIdent(baseViewName(id))}`);
    const rowCount = Number(countTable.getChild('n')?.get(0) ?? 0);
    const dataset: Dataset = {
      id,
      name: file.name.replace(/\.[^.]+$/, ''),
      source: { kind: 'file', filename: file.name },
      rawSchema,
      currentSchema: rawSchema,
      rowCount,
    };
    datasets.set(id, { dataset });
    recipe.steps.push({ kind: 'import', datasetId: id, opts });
    recipe.enabled.push(true);
    await recompileAll();
    return dataset;
  },

  async importUrl(url: string, opts: ImportOpts = {}): Promise<Dataset> {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`fetch failed: ${res.status}`);
    const buf = new Uint8Array(await res.arrayBuffer());
    const name = url.split('/').pop() ?? `url-${Date.now()}`;
    const file = new File([buf], name);
    return api.importFile(file, opts);
  },

  listDatasets(): Dataset[] {
    return Array.from(datasets.values()).map((m) => m.dataset);
  },

  async deleteDataset(id: DatasetId): Promise<void> {
    if (!datasets.has(id)) return;
    // Drop every step that targets or depends on this dataset.
    const keep: { step: RecipeStep; enabled: boolean }[] = [];
    const doomed = new Set<DatasetId>([id]);
    for (let i = 0; i < recipe.steps.length; i++) {
      const s = recipe.steps[i]!;
      const en = recipe.enabled[i]!;
      if (s.kind === 'join') {
        if (doomed.has(s.left) || doomed.has(s.right)) {
          doomed.add(s.outputId);
          continue;
        }
      } else if (s.kind === 'union') {
        if (s.inputs.some((x) => doomed.has(x))) {
          doomed.add(s.outputId);
          continue;
        }
      } else if (doomed.has(s.datasetId)) {
        continue;
      }
      keep.push({ step: s, enabled: en });
    }
    recipe.steps = keep.map((k) => k.step);
    recipe.enabled = keep.map((k) => k.enabled);
    for (const d of doomed) {
      datasets.delete(d);
      try {
        await run(`DROP VIEW IF EXISTS ${quoteIdent(currentViewName(d))}`);
        await run(`DROP TABLE IF EXISTS ${quoteIdent(baseViewName(d))}`);
        await run(`DROP VIEW IF EXISTS ${quoteIdent(baseViewName(d))}`);
      } catch {
        /* ignore */
      }
    }
    await recompileAll();
  },

  getRecipe(): Recipe {
    return JSON.parse(JSON.stringify(recipe));
  },

  async replaceRecipe(r: Recipe): Promise<void> {
    recipe = r;
    await recompileAll();
  },

  async applyStep(step: RecipeStep): Promise<void> {
    recipe.steps.push(step);
    recipe.enabled.push(true);
    await recompileAll();
  },

  /**
   * Promote the values of row `rowIndex` (0-based) as the new column names,
   * dropping rows [0..rowIndex] in the process. Composed of a `rename` step +
   * a `dropRows` step so the recipe remains replayable.
   */
  async promoteHeader(datasetId: DatasetId, rowIndex: number): Promise<void> {
    const schema = await materializeSchemaFor(datasetId);
    if (!schema.length) return;
    // Cast every column to VARCHAR so promoted names are always strings, even
    // when the underlying column is a date or number.
    const cols = schema
      .map((c) => `CAST(${quoteIdent(c.name)} AS VARCHAR) AS ${quoteIdent(c.name)}`)
      .join(', ');
    const t = await run(
      `WITH __r AS (SELECT ${cols}, (row_number() OVER () - 1) AS __pos FROM ${quoteIdent(currentViewName(datasetId))}) ` +
        `SELECT * FROM __r WHERE __pos = ${rowIndex} LIMIT 1`,
    );
    if (t.numRows === 0) throw new Error(`Row ${rowIndex + 1} is out of range`);
    const map: Record<string, string> = {};
    const seen = new Set<string>();
    for (const col of schema) {
      const raw = t.getChild(col.name)?.get(0);
      // Collapse whitespace, strip newlines, truncate to a sane length.
      let name = raw == null ? '' : String(raw).replace(/\s+/g, ' ').trim();
      if (name.length > 120) name = name.slice(0, 117) + '…';
      if (!name) name = col.name;
      let unique = name;
      let suffix = 1;
      while (seen.has(unique)) unique = `${name}_${suffix++}`;
      seen.add(unique);
      if (unique !== col.name) map[col.name] = unique;
    }
    const toDrop = Array.from({ length: rowIndex + 1 }, (_, i) => i);
    if (Object.keys(map).length) {
      recipe.steps.push({ kind: 'rename', datasetId, map });
      recipe.enabled.push(true);
    }
    recipe.steps.push({
      kind: 'dropRows',
      datasetId,
      indices: toDrop,
      label: `Promote row ${rowIndex + 1} to header`,
    });
    recipe.enabled.push(true);
    await recompileAll();
  },

  async dropRows(datasetId: DatasetId, indices: number[]): Promise<void> {
    if (!indices.length) return;
    recipe.steps.push({ kind: 'dropRows', datasetId, indices });
    recipe.enabled.push(true);
    await recompileAll();
  },

  async setStepEnabled(index: number, enabled: boolean): Promise<void> {
    if (!recipe.enabled[index] === !enabled) return;
    recipe.enabled[index] = enabled;
    await recompileAll();
  },

  async removeStep(index: number): Promise<void> {
    recipe.steps.splice(index, 1);
    recipe.enabled.splice(index, 1);
    await recompileAll();
  },

  async replaceStep(index: number, step: RecipeStep): Promise<void> {
    recipe.steps[index] = step;
    await recompileAll();
  },

  async reorderSteps(order: number[]): Promise<void> {
    recipe.steps = order.map((i) => recipe.steps[i]!);
    recipe.enabled = order.map((i) => recipe.enabled[i]!);
    await recompileAll();
  },

  async query(datasetId: DatasetId, sql: string): Promise<ArrowIPC> {
    const view = currentViewName(datasetId);
    const final = sql.replace(/\bCURRENT\b/g, quoteIdent(view));
    return arrowIpc(final);
  },

  async page(datasetId: DatasetId, offset: number, limit: number): Promise<ArrowIPC> {
    return arrowIpc(
      `SELECT * FROM ${quoteIdent(currentViewName(datasetId))} LIMIT ${limit} OFFSET ${offset}`,
    );
  },

  /**
   * Preview the cell values at a single row position (0-based) as strings.
   * Used by the Promote-to-headers control to show the user what they're about
   * to commit to. Every value is cast to VARCHAR so dates/numbers come through
   * as readable text.
   */
  async previewRow(datasetId: DatasetId, rowIndex: number): Promise<{ column: string; value: string | null }[]> {
    const schema = await materializeSchemaFor(datasetId);
    if (!schema.length) return [];
    const cols = schema
      .map((c) => `CAST(${quoteIdent(c.name)} AS VARCHAR) AS ${quoteIdent(c.name)}`)
      .join(', ');
    const t = await run(
      `WITH __r AS (SELECT ${cols}, (row_number() OVER () - 1) AS __pos FROM ${quoteIdent(currentViewName(datasetId))}) ` +
        `SELECT * FROM __r WHERE __pos = ${rowIndex} LIMIT 1`,
    );
    if (t.numRows === 0) return [];
    return schema.map((c) => {
      const v = t.getChild(c.name)?.get(0);
      return { column: c.name, value: v == null ? null : String(v) };
    });
  },

  async schema(datasetId: DatasetId): Promise<ColumnSchema[]> {
    return materializeSchemaFor(datasetId);
  },

  /**
   * Column summary. Fast path for a *single* column (unchanged). For the
   * all-columns case we collapse per-column null/distinct/numeric-stats into
   * ONE big aggregation query so we don't make 3N round-trips for a wide table.
   * Categorical top-values still need their own GROUP BY per column; those are
   * only run when the caller asked for a single column.
   */
  async summary(datasetId: DatasetId, column?: string): Promise<Summary> {
    const view = currentViewName(datasetId);
    const schema = await materializeSchemaFor(datasetId);
    const cols = column ? schema.filter((c) => c.name === column) : schema;
    if (!cols.length) return { rowCount: 0, columns: [] };

    // One query collects everything except categorical top-values.
    const parts: string[] = ['count(*)::BIGINT AS _n'];
    cols.forEach((c, i) => {
      const q = quoteIdent(c.name);
      parts.push(
        `(count(*) - count(${q}))::BIGINT AS nulls_${i}`,
        `approx_count_distinct(${q})::BIGINT AS dcnt_${i}`,
      );
      if (c.type === 'integer' || c.type === 'double') {
        parts.push(
          `min(${q}) AS mn_${i}`,
          `max(${q}) AS mx_${i}`,
          `avg(${q}) AS avg_${i}`,
          `median(${q}) AS med_${i}`,
          `stddev_samp(${q}) AS sd_${i}`,
          `quantile_cont(${q}, 0.25) AS q1_${i}`,
          `quantile_cont(${q}, 0.75) AS q3_${i}`,
        );
      }
    });
    const aggT = await run(`SELECT ${parts.join(', ')} FROM ${quoteIdent(view)}`);
    const rowCount = Number(aggT.getChild('_n')?.get(0) ?? 0);

    const columns: Summary['columns'] = [];
    for (let i = 0; i < cols.length; i++) {
      const c = cols[i]!;
      const nullCount = Number(aggT.getChild(`nulls_${i}`)?.get(0) ?? 0);
      const distinctCount = Number(aggT.getChild(`dcnt_${i}`)?.get(0) ?? 0);
      if (c.type === 'integer' || c.type === 'double') {
        columns.push({
          name: c.name,
          type: c.type,
          nullCount,
          distinctCount,
          min: toNumOrNull(aggT.getChild(`mn_${i}`)?.get(0)),
          max: toNumOrNull(aggT.getChild(`mx_${i}`)?.get(0)),
          mean: toNumOrNull(aggT.getChild(`avg_${i}`)?.get(0)),
          median: toNumOrNull(aggT.getChild(`med_${i}`)?.get(0)),
          stddev: toNumOrNull(aggT.getChild(`sd_${i}`)?.get(0)),
          q1: toNumOrNull(aggT.getChild(`q1_${i}`)?.get(0)),
          q3: toNumOrNull(aggT.getChild(`q3_${i}`)?.get(0)),
        });
      } else if (column) {
        // Only fetch top values when the caller asked for a specific column.
        const q = quoteIdent(c.name);
        const s = await run(
          `SELECT ${q} AS v, count(*)::BIGINT AS c FROM ${quoteIdent(view)} WHERE ${q} IS NOT NULL GROUP BY ${q} ORDER BY c DESC LIMIT 10`,
        );
        const topValues: { value: string; count: number }[] = [];
        for (let j = 0; j < s.numRows; j++) {
          topValues.push({
            value: String(s.getChild('v')?.get(j) ?? ''),
            count: Number(s.getChild('c')?.get(j) ?? 0),
          });
        }
        columns.push({ name: c.name, type: c.type, nullCount, distinctCount, topValues });
      } else {
        columns.push({ name: c.name, type: c.type, nullCount, distinctCount });
      }
    }
    return { rowCount, columns };
  },

  async distribution(datasetId: DatasetId, column: string, opts: DistOpts = {}): Promise<DistResult> {
    const view = currentViewName(datasetId);
    const q = quoteIdent(column);
    const kind = opts.kind ?? 'histogram';
    const bins = opts.bins ?? 30;
    const summary = (await api.summary(datasetId, column)).columns[0]!;
    if (kind === 'histogram') {
      const t = await run(
        `WITH rng AS (SELECT min(${q}) AS mn, max(${q}) AS mx FROM ${quoteIdent(view)}), ` +
          `b AS (SELECT least(${bins - 1}, greatest(0, cast(floor((${q} - (SELECT mn FROM rng)) / NULLIF(((SELECT mx FROM rng) - (SELECT mn FROM rng)) / ${bins}, 0)) AS INTEGER))) AS bin FROM ${quoteIdent(view)} WHERE ${q} IS NOT NULL) ` +
          `SELECT bin, count(*)::BIGINT AS cnt, ` +
          `(SELECT mn FROM rng) + bin * (((SELECT mx FROM rng) - (SELECT mn FROM rng)) / ${bins}) AS x0, ` +
          `(SELECT mn FROM rng) + (bin + 1) * (((SELECT mx FROM rng) - (SELECT mn FROM rng)) / ${bins}) AS x1 ` +
          `FROM b GROUP BY bin ORDER BY bin`,
      );
      const out: DistResult['bins'] = [];
      for (let i = 0; i < t.numRows; i++) {
        out!.push({
          x0: Number(t.getChild('x0')?.get(i) ?? 0),
          x1: Number(t.getChild('x1')?.get(i) ?? 0),
          count: Number(t.getChild('cnt')?.get(i) ?? 0),
        });
      }
      return { column, kind, bins: out, summary };
    }
    if (kind === 'ecdf') {
      const limit = opts.sampleLimit ?? 100_000;
      const t = await run(
        `WITH s AS (SELECT ${q} AS x FROM ${quoteIdent(view)} WHERE ${q} IS NOT NULL ORDER BY ${q} LIMIT ${limit}), ` +
          `r AS (SELECT x, row_number() OVER (ORDER BY x) AS rn, count(*) OVER () AS n FROM s) ` +
          `SELECT x, rn::DOUBLE / n AS p FROM r`,
      );
      const ecdf: DistResult['ecdf'] = [];
      for (let i = 0; i < t.numRows; i++) {
        ecdf!.push({ x: Number(t.getChild('x')?.get(i) ?? 0), p: Number(t.getChild('p')?.get(i) ?? 0) });
      }
      return { column, kind, ecdf, summary };
    }
    if (kind === 'qq') {
      // Sample sorted values; pair against normal quantiles via inverse erf approx.
      const limit = opts.sampleLimit ?? 5000;
      const t = await run(
        `WITH s AS (SELECT ${q} AS x FROM ${quoteIdent(view)} WHERE ${q} IS NOT NULL ORDER BY ${q}), ` +
          `r AS (SELECT x, row_number() OVER () AS rn, count(*) OVER () AS n FROM s) ` +
          `SELECT x, (rn - 0.5) / n AS p FROM r WHERE rn % greatest(1, (n / ${limit})::INTEGER) = 0`,
      );
      const qq: DistResult['qq'] = [];
      for (let i = 0; i < t.numRows; i++) {
        const p = Number(t.getChild('p')?.get(i) ?? 0);
        const x = Number(t.getChild('x')?.get(i) ?? 0);
        qq!.push({ theoretical: invNormal(p), sample: x });
      }
      return { column, kind, qq, summary };
    }
    // density via KDE -> computed in JS from sampled data (DuckDB doesn't have KDE builtin).
    const limit = opts.sampleLimit ?? 10_000;
    const t = await run(
      `SELECT ${q} AS x FROM ${quoteIdent(view)} WHERE ${q} IS NOT NULL USING SAMPLE ${limit} ROWS`,
    );
    const xs: number[] = [];
    for (let i = 0; i < t.numRows; i++) xs.push(Number(t.getChild('x')?.get(i) ?? 0));
    const density = kde(xs, bins);
    return { column, kind: 'density', density, summary };
  },

  /**
   * Missingness report. Avoids O(N) and O(N²) round-trips for wide datasets:
   *   - All per-column null counts are gathered in ONE query using conditional
   *     aggregation.
   *   - φ co-occurrence defaults to the top-K columns by null rate (K=20) so a
   *     Qualtrics-style export with 300 columns doesn't spawn 90k round-trips.
   *   - UpSet patterns likewise use the top-K columns and cap to the top
   *     patterns.
   */
  async missingness(
    datasetId: DatasetId,
    opts: { maxCoOccur?: number } = {},
  ): Promise<MissingReport> {
    const view = currentViewName(datasetId);
    const schema = await materializeSchemaFor(datasetId);
    const maxCoOccur = opts.maxCoOccur ?? 20;

    if (!schema.length) return { rowCount: 0, columns: [] };

    // 1) Single query: row count + per-column null counts.
    const nullExprs = schema
      .map((c, i) => `count(*) - count(${quoteIdent(c.name)}) AS n${i}`)
      .join(', ');
    const aggT = await run(
      `SELECT count(*)::BIGINT AS n, ${nullExprs} FROM ${quoteIdent(view)}`,
    );
    const rowCount = Number(aggT.getChild('n')?.get(0) ?? 0);
    const columns: MissingReport['columns'] = schema.map((c, i) => {
      const nulls = Number(aggT.getChild(`n${i}`)?.get(0) ?? 0);
      return { name: c.name, nullCount: nulls, nullRate: rowCount ? nulls / rowCount : 0 };
    });

    // 2) Pick top-K columns (by null rate) for φ co-occurrence + UpSet.
    const ranked = [...columns]
      .map((c, i) => ({ c, i }))
      .filter(({ c }) => c.nullCount > 0)
      .sort((a, b) => b.c.nullRate - a.c.nullRate)
      .slice(0, maxCoOccur);
    const selectedSchemaIdx = ranked.map((r) => r.i);
    const selected = selectedSchemaIdx.map((i) => schema[i]!);

    // Default to a full-of-zeros phi so downstream UI never crashes.
    const phi = Array.from({ length: selected.length }, () =>
      new Array<number>(selected.length).fill(0),
    );
    if (selected.length > 1) {
      // Single query: for every (i, j) with i <= j, emit a, b, c, d counts.
      const parts: string[] = [];
      for (let i = 0; i < selected.length; i++) {
        const ci = quoteIdent(selected[i]!.name);
        for (let j = i; j < selected.length; j++) {
          if (i === j) continue;
          const cj = quoteIdent(selected[j]!.name);
          const tag = `${i}_${j}`;
          parts.push(
            `sum(CASE WHEN ${ci} IS NULL AND ${cj} IS NULL THEN 1 ELSE 0 END)::BIGINT AS a_${tag}`,
            `sum(CASE WHEN ${ci} IS NULL AND ${cj} IS NOT NULL THEN 1 ELSE 0 END)::BIGINT AS b_${tag}`,
            `sum(CASE WHEN ${ci} IS NOT NULL AND ${cj} IS NULL THEN 1 ELSE 0 END)::BIGINT AS c_${tag}`,
            `sum(CASE WHEN ${ci} IS NOT NULL AND ${cj} IS NOT NULL THEN 1 ELSE 0 END)::BIGINT AS d_${tag}`,
          );
        }
      }
      if (parts.length) {
        const phiT = await run(`SELECT ${parts.join(', ')} FROM ${quoteIdent(view)}`);
        for (let i = 0; i < selected.length; i++) {
          phi[i]![i] = 1;
          for (let j = i + 1; j < selected.length; j++) {
            const tag = `${i}_${j}`;
            const a = Number(phiT.getChild(`a_${tag}`)?.get(0) ?? 0);
            const b = Number(phiT.getChild(`b_${tag}`)?.get(0) ?? 0);
            const c = Number(phiT.getChild(`c_${tag}`)?.get(0) ?? 0);
            const d = Number(phiT.getChild(`d_${tag}`)?.get(0) ?? 0);
            const denom = Math.sqrt((a + b) * (c + d) * (a + c) * (b + d));
            const val = denom === 0 ? 0 : (a * d - b * c) / denom;
            phi[i]![j] = val;
            phi[j]![i] = val;
          }
        }
      }
    } else if (selected.length === 1) {
      phi[0]![0] = 1;
    }

    // 3) UpSet patterns on the selected columns only.
    let upset: MissingReport['upset'] = [];
    if (selected.length) {
      const flags = selected
        .map((c) => `CASE WHEN ${quoteIdent(c.name)} IS NULL THEN '1' ELSE '0' END`)
        .join(' || ');
      const upT = await run(
        `SELECT ${flags} AS pat, count(*)::BIGINT AS cnt FROM ${quoteIdent(view)} GROUP BY pat ORDER BY cnt DESC LIMIT 20`,
      );
      for (let i = 0; i < upT.numRows; i++) {
        upset.push({
          pattern: String(upT.getChild('pat')?.get(i) ?? ''),
          count: Number(upT.getChild('cnt')?.get(i) ?? 0),
        });
      }
    }

    return {
      rowCount,
      columns,
      coOccurrence: { columns: selected.map((c) => c.name), phi },
      upset,
    };
  },

  async exportData(datasetId: DatasetId, format: ExportFormat): Promise<Blob> {
    const view = currentViewName(datasetId);
    if (format === 'csv' || format === 'tsv') {
      const delim = format === 'tsv' ? "'\\t'" : "','";
      const out = `/tmp/export_${datasetId}.${format}`;
      await run(`COPY (SELECT * FROM ${quoteIdent(view)}) TO ${quoteLit(out)} WITH (FORMAT CSV, HEADER true, DELIMITER ${delim})`);
      const db = await getDB();
      const buf = await db.copyFileToBuffer(out);
      return new Blob([buf as BlobPart], { type: 'text/csv' });
    }
    if (format === 'parquet') {
      const out = `/tmp/export_${datasetId}.parquet`;
      await run(`COPY (SELECT * FROM ${quoteIdent(view)}) TO ${quoteLit(out)} (FORMAT PARQUET)`);
      const db = await getDB();
      const buf = await db.copyFileToBuffer(out);
      return new Blob([buf as BlobPart], { type: 'application/octet-stream' });
    }
    if (format === 'arrow') {
      const ipc = await arrowIpc(`SELECT * FROM ${quoteIdent(view)}`);
      return new Blob([ipc as BlobPart], { type: 'application/octet-stream' });
    }
    if (format === 'json' || format === 'ndjson') {
      const out = `/tmp/export_${datasetId}.${format === 'ndjson' ? 'ndjson' : 'json'}`;
      const arrayFlag = format === 'json' ? 'ARRAY true' : 'ARRAY false';
      await run(`COPY (SELECT * FROM ${quoteIdent(view)}) TO ${quoteLit(out)} (FORMAT JSON, ${arrayFlag})`);
      const db = await getDB();
      const buf = await db.copyFileToBuffer(out);
      return new Blob([buf as BlobPart], { type: 'application/json' });
    }
    // xlsx: emit CSV and let main thread convert via SheetJS.
    const csvBlob = await api.exportData(datasetId, 'csv');
    return csvBlob;
  },
};

function toNumOrNull(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/** Inverse normal CDF via Beasley-Springer-Moro approximation. */
function invNormal(p: number): number {
  if (p <= 0 || p >= 1) return 0;
  const a = [-3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.38357751867269e2, -3.066479806614716e1, 2.506628277459239];
  const b = [-5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1, -1.328068155288572e1];
  const c = [-7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416];
  const pLow = 0.02425;
  const pHigh = 1 - pLow;
  let q: number, r: number;
  if (p < pLow) {
    q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0]! * q + c[1]!) * q + c[2]!) * q + c[3]!) * q + c[4]!) * q + c[5]!) / ((((d[0]! * q + d[1]!) * q + d[2]!) * q + d[3]!) * q + 1);
  } else if (p <= pHigh) {
    q = p - 0.5;
    r = q * q;
    return ((((((a[0]! * r + a[1]!) * r + a[2]!) * r + a[3]!) * r + a[4]!) * r + a[5]!) * q) / (((((b[0]! * r + b[1]!) * r + b[2]!) * r + b[3]!) * r + b[4]!) * r + 1);
  }
  q = Math.sqrt(-2 * Math.log(1 - p));
  return -(((((c[0]! * q + c[1]!) * q + c[2]!) * q + c[3]!) * q + c[4]!) * q + c[5]!) / ((((d[0]! * q + d[1]!) * q + d[2]!) * q + d[3]!) * q + 1);
}

/** Simple KDE with Silverman's rule of thumb bandwidth. */
function kde(xs: number[], bins: number): { x: number; y: number }[] {
  if (xs.length === 0) return [];
  const n = xs.length;
  const mean = xs.reduce((a, b) => a + b, 0) / n;
  const variance = xs.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, n - 1);
  const sd = Math.sqrt(variance);
  const sorted = [...xs].sort((a, b) => a - b);
  const iqr = sorted[Math.floor(0.75 * n)]! - sorted[Math.floor(0.25 * n)]!;
  const sigma = Math.min(sd || 1, (iqr || sd || 1) / 1.34);
  const h = 0.9 * sigma * Math.pow(n, -1 / 5) || 1;
  const min = sorted[0]!;
  const max = sorted[n - 1]!;
  const step = (max - min) / Math.max(1, bins);
  const out: { x: number; y: number }[] = [];
  for (let i = 0; i <= bins; i++) {
    const x = min + i * step;
    let sum = 0;
    for (const v of xs) {
      const u = (x - v) / h;
      sum += Math.exp(-0.5 * u * u);
    }
    out.push({ x, y: sum / (n * h * Math.sqrt(2 * Math.PI)) });
  }
  return out;
}

Comlink.expose(api);

export type Engine = typeof api;
