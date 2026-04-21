import type { ColumnSchema, DatasetId } from '../types';
import type { RecipeStep, TransformOp } from './types';
import { castExpr, quoteIdent, quoteLit, toCamel, toKebab, toSnake, toTitle } from './sqlUtils';

/**
 * Compilation context. `inputRef(id)` returns the SQL identifier/table name
 * that represents the *current* state of dataset `id` before this step runs.
 */
export interface CompileCtx {
  /** Schema of the dataset at input time, per dataset id. */
  schemas: Map<DatasetId, ColumnSchema[]>;
  /** Returns the SQL table/view name to read input rows for dataset `id`. */
  inputRef: (id: DatasetId) => string;
}

export interface CompiledStep {
  /** Dataset that gets mutated or produced. */
  target: DatasetId;
  /** SELECT statement that produces the new state of `target`. */
  sql: string;
  /** Resulting schema after this step. */
  outSchema: ColumnSchema[];
}

function tf(ref: string, col: string, op: TransformOp, params: Record<string, unknown> = {}): string {
  const c = `${ref}.${quoteIdent(col)}`;
  switch (op) {
    case 'log':
      return `ln(${c})`;
    case 'log1p':
      return `ln(1 + ${c})`;
    case 'log10':
      return `log10(${c})`;
    case 'sqrt':
      return `sqrt(${c})`;
    case 'square':
      return `(${c}) * (${c})`;
    case 'reciprocal':
      return `1.0 / NULLIF(${c}, 0)`;
    case 'abs':
      return `abs(${c})`;
    case 'sign':
      return `sign(${c})`;
    case 'round': {
      const digits = typeof params.digits === 'number' ? params.digits : 0;
      return `round(${c}, ${digits})`;
    }
    case 'zscore':
      return `(${c} - avg(${c}) OVER ()) / NULLIF(stddev_samp(${c}) OVER (), 0)`;
    case 'minmax':
      return `(${c} - min(${c}) OVER ()) / NULLIF((max(${c}) OVER () - min(${c}) OVER ()), 0)`;
    case 'robust':
      return `(${c} - median(${c}) OVER ()) / NULLIF((quantile_cont(${c}, 0.75) OVER () - quantile_cont(${c}, 0.25) OVER ()), 0)`;
    case 'winsorize': {
      const lo = typeof params.pLow === 'number' ? params.pLow : 0.01;
      const hi = typeof params.pHigh === 'number' ? params.pHigh : 0.99;
      return `greatest(least(${c}, quantile_cont(${c}, ${hi}) OVER ()), quantile_cont(${c}, ${lo}) OVER ())`;
    }
    case 'rankINT': {
      // Blom's rank-based inverse normal transform:
      // z = Φ⁻¹((rank - 3/8) / (n + 1/4))
      return `sqrt(2) * erfinv(2 * ((rank() OVER (ORDER BY ${c}) - 0.375) / (count(${c}) OVER () + 0.25)) - 1)`;
    }
    case 'boxcox':
    case 'yeojohnson': {
      // Uses user-supplied lambda; MLE estimation is done in a prior step via a summary call.
      const lambda = typeof params.lambda === 'number' ? params.lambda : 0;
      if (op === 'boxcox') {
        if (lambda === 0) return `ln(${c})`;
        return `(power(${c}, ${lambda}) - 1) / ${lambda}`;
      }
      // Yeo–Johnson
      if (lambda === 0) {
        return `CASE WHEN ${c} >= 0 THEN ln(${c} + 1) ELSE -((power(-${c} + 1, 2) - 1) / 2) END`;
      }
      if (lambda === 2) {
        return `CASE WHEN ${c} >= 0 THEN (power(${c} + 1, ${lambda}) - 1) / ${lambda} ELSE -ln(-${c} + 1) END`;
      }
      return `CASE WHEN ${c} >= 0 THEN (power(${c} + 1, ${lambda}) - 1) / ${lambda} ELSE -((power(-${c} + 1, 2 - ${lambda}) - 1) / (2 - ${lambda})) END`;
    }
  }
}

function newNameFor(col: string, op: TransformOp, target: 'new' | 'overwrite', newName?: string): string {
  if (target === 'overwrite') return col;
  return newName ?? `${col}_${op}`;
}

function renameMap(schema: ColumnSchema[], map: Record<string, string>): ColumnSchema[] {
  return schema.map((c) => (map[c.name] ? { ...c, name: map[c.name]! } : c));
}

function applyBulkRename(
  names: string[],
  step: Extract<RecipeStep, { kind: 'bulkRename' }>,
): Record<string, string> {
  const scope = step.scope === 'selected' && step.columns ? step.columns : names;
  const re = step.regex ? new RegExp(step.pattern, 'g') : null;
  const out: Record<string, string> = {};
  for (const n of names) {
    if (!scope.includes(n)) continue;
    let v = n;
    if (step.pattern) {
      v = re ? v.replace(re, step.replacement) : v.split(step.pattern).join(step.replacement);
    }
    if (step.trim) v = v.trim();
    if (step.prefixStrip && v.startsWith(step.prefixStrip)) v = v.slice(step.prefixStrip.length);
    if (step.suffixStrip && v.endsWith(step.suffixStrip)) v = v.slice(0, v.length - step.suffixStrip.length);
    if (step.prefixAdd) v = step.prefixAdd + v;
    if (step.suffixAdd) v = v + step.suffixAdd;
    switch (step.caseMode) {
      case 'snake':
        v = toSnake(v);
        break;
      case 'camel':
        v = toCamel(v);
        break;
      case 'kebab':
        v = toKebab(v);
        break;
      case 'title':
        v = toTitle(v);
        break;
      case 'upper':
        v = v.toUpperCase();
        break;
      case 'lower':
        v = v.toLowerCase();
        break;
      default:
        break;
    }
    if (v !== n) out[n] = v;
  }
  return out;
}

export function compileStep(step: RecipeStep, ctx: CompileCtx): CompiledStep {
  switch (step.kind) {
    case 'import': {
      const schema = ctx.schemas.get(step.datasetId) ?? [];
      const ref = ctx.inputRef(step.datasetId);
      return { target: step.datasetId, sql: `SELECT * FROM ${ref}`, outSchema: schema };
    }
    case 'rename': {
      const inSchema = ctx.schemas.get(step.datasetId) ?? [];
      const projections = inSchema.map((c) => {
        const to = step.map[c.name];
        return to ? `${quoteIdent(c.name)} AS ${quoteIdent(to)}` : quoteIdent(c.name);
      });
      return {
        target: step.datasetId,
        sql: `SELECT ${projections.join(', ')} FROM ${ctx.inputRef(step.datasetId)}`,
        outSchema: renameMap(inSchema, step.map),
      };
    }
    case 'bulkRename': {
      const inSchema = ctx.schemas.get(step.datasetId) ?? [];
      const names = inSchema.map((c) => c.name);
      const map = applyBulkRename(names, step);
      const projections = inSchema.map((c) => {
        const to = map[c.name];
        return to ? `${quoteIdent(c.name)} AS ${quoteIdent(to)}` : quoteIdent(c.name);
      });
      return {
        target: step.datasetId,
        sql: `SELECT ${projections.join(', ')} FROM ${ctx.inputRef(step.datasetId)}`,
        outSchema: renameMap(inSchema, map),
      };
    }
    case 'retype': {
      const inSchema = ctx.schemas.get(step.datasetId) ?? [];
      const ref = ctx.inputRef(step.datasetId);
      const projections = inSchema.map((c) => {
        if (c.name !== step.column) return quoteIdent(c.name);
        return `${castExpr(c.name, step.to, step.format, step.onError ?? 'null')} AS ${quoteIdent(c.name)}`;
      });
      return {
        target: step.datasetId,
        sql: `SELECT ${projections.join(', ')} FROM ${ref}`,
        outSchema: inSchema.map((c) => (c.name === step.column ? { ...c, type: step.to } : c)),
      };
    }
    case 'setLevels': {
      const inSchema = ctx.schemas.get(step.datasetId) ?? [];
      const ref = ctx.inputRef(step.datasetId);
      return {
        target: step.datasetId,
        sql: `SELECT * FROM ${ref}`,
        outSchema: inSchema.map((c) =>
          c.name === step.column ? { ...c, type: 'categorical', levels: step.levels } : c,
        ),
      };
    }
    case 'renameLevel': {
      const inSchema = ctx.schemas.get(step.datasetId) ?? [];
      const ref = ctx.inputRef(step.datasetId);
      const projections = inSchema.map((c) => {
        if (c.name !== step.column) return quoteIdent(c.name);
        return `CASE WHEN ${quoteIdent(c.name)} = ${quoteLit(step.from)} THEN ${quoteLit(step.to)} ELSE ${quoteIdent(c.name)} END AS ${quoteIdent(c.name)}`;
      });
      return {
        target: step.datasetId,
        sql: `SELECT ${projections.join(', ')} FROM ${ref}`,
        outSchema: inSchema.map((c) => {
          if (c.name !== step.column || !c.levels) return c;
          return { ...c, levels: c.levels.map((lv) => (lv === step.from ? step.to : lv)) };
        }),
      };
    }
    case 'drop': {
      const inSchema = ctx.schemas.get(step.datasetId) ?? [];
      const kept = inSchema.filter((c) => !step.columns.includes(c.name));
      return {
        target: step.datasetId,
        sql: `SELECT ${kept.map((c) => quoteIdent(c.name)).join(', ') || '1'} FROM ${ctx.inputRef(step.datasetId)}`,
        outSchema: kept,
      };
    }
    case 'select': {
      const inSchema = ctx.schemas.get(step.datasetId) ?? [];
      const order = step.columns;
      const kept = order
        .map((n) => inSchema.find((c) => c.name === n))
        .filter((c): c is ColumnSchema => !!c);
      return {
        target: step.datasetId,
        sql: `SELECT ${kept.map((c) => quoteIdent(c.name)).join(', ') || '1'} FROM ${ctx.inputRef(step.datasetId)}`,
        outSchema: kept,
      };
    }
    case 'reorder': {
      const inSchema = ctx.schemas.get(step.datasetId) ?? [];
      const ordered = step.order
        .map((n) => inSchema.find((c) => c.name === n))
        .filter((c): c is ColumnSchema => !!c);
      const remainder = inSchema.filter((c) => !step.order.includes(c.name));
      const out = [...ordered, ...remainder];
      return {
        target: step.datasetId,
        sql: `SELECT ${out.map((c) => quoteIdent(c.name)).join(', ')} FROM ${ctx.inputRef(step.datasetId)}`,
        outSchema: out,
      };
    }
    case 'filter': {
      const inSchema = ctx.schemas.get(step.datasetId) ?? [];
      return {
        target: step.datasetId,
        sql: `SELECT * FROM ${ctx.inputRef(step.datasetId)} WHERE ${step.expr}`,
        outSchema: inSchema,
      };
    }
    case 'sort': {
      const inSchema = ctx.schemas.get(step.datasetId) ?? [];
      const by = step.by.map((k) => `${quoteIdent(k.column)} ${k.desc ? 'DESC' : 'ASC'}`).join(', ');
      return {
        target: step.datasetId,
        sql: `SELECT * FROM ${ctx.inputRef(step.datasetId)} ORDER BY ${by}`,
        outSchema: inSchema,
      };
    }
    case 'derive': {
      const inSchema = ctx.schemas.get(step.datasetId) ?? [];
      const projections = [
        ...inSchema.map((c) => quoteIdent(c.name)),
        `(${step.expr}) AS ${quoteIdent(step.newColumn)}`,
      ];
      return {
        target: step.datasetId,
        sql: `SELECT ${projections.join(', ')} FROM ${ctx.inputRef(step.datasetId)}`,
        outSchema: [
          ...inSchema,
          { name: step.newColumn, type: step.type ?? 'double', nullable: true },
        ],
      };
    }
    case 'transform': {
      const inSchema = ctx.schemas.get(step.datasetId) ?? [];
      const ref = ctx.inputRef(step.datasetId);
      const name = newNameFor(step.column, step.op, step.target, step.newName);
      const expr = tf(ref, step.column, step.op, step.params);
      if (step.target === 'overwrite') {
        const projections = inSchema.map((c) =>
          c.name === step.column
            ? `${expr} AS ${quoteIdent(name)}`
            : quoteIdent(c.name),
        );
        return {
          target: step.datasetId,
          sql: `SELECT ${projections.join(', ')} FROM ${ref}`,
          outSchema: inSchema.map((c) => (c.name === step.column ? { ...c, type: 'double' } : c)),
        };
      }
      const projections = [...inSchema.map((c) => quoteIdent(c.name)), `${expr} AS ${quoteIdent(name)}`];
      return {
        target: step.datasetId,
        sql: `SELECT ${projections.join(', ')} FROM ${ref}`,
        outSchema: [...inSchema, { name, type: 'double', nullable: true }],
      };
    }
    case 'impute': {
      const inSchema = ctx.schemas.get(step.datasetId) ?? [];
      const ref = ctx.inputRef(step.datasetId);
      const col = quoteIdent(step.column);
      let impExpr = '';
      switch (step.strategy) {
        case 'dropRow':
          return {
            target: step.datasetId,
            sql: `SELECT * FROM ${ref} WHERE ${col} IS NOT NULL`,
            outSchema: inSchema,
          };
        case 'constant': {
          const v = step.params?.value;
          impExpr = `COALESCE(${col}, ${typeof v === 'number' ? v : quoteLit(String(v ?? ''))})`;
          break;
        }
        case 'mean':
          impExpr = `COALESCE(${col}, avg(${col}) OVER ())`;
          break;
        case 'median':
          impExpr = `COALESCE(${col}, median(${col}) OVER ())`;
          break;
        case 'mode':
          impExpr = `COALESCE(${col}, mode(${col}) OVER ())`;
          break;
        case 'ffill':
          impExpr = `COALESCE(${col}, last_value(${col} IGNORE NULLS) OVER (ORDER BY __row__ ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW))`;
          break;
        case 'bfill':
          impExpr = `COALESCE(${col}, first_value(${col} IGNORE NULLS) OVER (ORDER BY __row__ ROWS BETWEEN CURRENT ROW AND UNBOUNDED FOLLOWING))`;
          break;
        case 'groupMean': {
          const groups = (step.params?.groupBy as string[] | undefined) ?? [];
          const partition = groups.map(quoteIdent).join(', ');
          impExpr = `COALESCE(${col}, avg(${col}) OVER (PARTITION BY ${partition || "'_'"}))`;
          break;
        }
        case 'groupMedian': {
          const groups = (step.params?.groupBy as string[] | undefined) ?? [];
          const partition = groups.map(quoteIdent).join(', ');
          impExpr = `COALESCE(${col}, median(${col}) OVER (PARTITION BY ${partition || "'_'"}))`;
          break;
        }
      }
      const rowed = step.strategy === 'ffill' || step.strategy === 'bfill'
        ? `(SELECT *, row_number() OVER () AS __row__ FROM ${ref})`
        : ref;
      const projections = inSchema.map((c) =>
        c.name === step.column ? `${impExpr} AS ${quoteIdent(c.name)}` : quoteIdent(c.name),
      );
      return {
        target: step.datasetId,
        sql: `SELECT ${projections.join(', ')} FROM ${rowed}`,
        outSchema: inSchema,
      };
    }
    case 'bin': {
      const inSchema = ctx.schemas.get(step.datasetId) ?? [];
      const ref = ctx.inputRef(step.datasetId);
      const col = quoteIdent(step.column);
      let binExpr = '';
      if (step.method === 'quantile') {
        const k = step.k ?? 4;
        binExpr = `ntile(${k}) OVER (ORDER BY ${col})`;
      } else if (step.method === 'equalwidth') {
        const k = step.k ?? 10;
        binExpr = `least(${k}, greatest(1, cast(floor((${col} - min(${col}) OVER ()) / NULLIF((max(${col}) OVER () - min(${col}) OVER ()), 0) * ${k}) + 1 AS INTEGER)))`;
      } else {
        const breaks = step.breaks ?? [];
        const cases = breaks
          .map((b, i) => `WHEN ${col} <= ${b} THEN ${i + 1}`)
          .join(' ');
        binExpr = `CASE ${cases} ELSE ${breaks.length + 1} END`;
      }
      const projections = [...inSchema.map((c) => quoteIdent(c.name)), `${binExpr} AS ${quoteIdent(step.newColumn)}`];
      return {
        target: step.datasetId,
        sql: `SELECT ${projections.join(', ')} FROM ${ref}`,
        outSchema: [...inSchema, { name: step.newColumn, type: 'integer', nullable: true }],
      };
    }
    case 'dropDuplicates': {
      const inSchema = ctx.schemas.get(step.datasetId) ?? [];
      const ref = ctx.inputRef(step.datasetId);
      const order = step.keep === 'first' ? 'ASC' : 'DESC';
      const keys = step.keys.map(quoteIdent).join(', ');
      const cols = inSchema.map((c) => quoteIdent(c.name)).join(', ');
      return {
        target: step.datasetId,
        sql: `WITH __r AS (SELECT *, row_number() OVER (PARTITION BY ${keys} ORDER BY ROWID ${order}) AS __rn FROM ${ref}) SELECT ${cols} FROM __r WHERE __rn = 1`,
        outSchema: inSchema,
      };
    }
    case 'dropMissing': {
      const inSchema = ctx.schemas.get(step.datasetId) ?? [];
      const ref = ctx.inputRef(step.datasetId);
      const cols = step.columns ?? inSchema.map((c) => c.name);
      const preds = cols.map((c) => `${quoteIdent(c)} IS NOT NULL`);
      const where = step.how === 'any' ? preds.join(' AND ') : preds.join(' OR ');
      return {
        target: step.datasetId,
        sql: `SELECT * FROM ${ref} WHERE ${where}`,
        outSchema: inSchema,
      };
    }
    case 'dropRows': {
      const inSchema = ctx.schemas.get(step.datasetId) ?? [];
      const ref = ctx.inputRef(step.datasetId);
      const cols = inSchema.map((c) => quoteIdent(c.name)).join(', ');
      const idx = step.indices.length ? step.indices.join(', ') : '-1';
      return {
        target: step.datasetId,
        sql: `WITH __r AS (SELECT *, (row_number() OVER () - 1) AS __pos FROM ${ref}) SELECT ${cols} FROM __r WHERE __pos NOT IN (${idx})`,
        outSchema: inSchema,
      };
    }
    case 'flagOutliers': {
      const inSchema = ctx.schemas.get(step.datasetId) ?? [];
      const ref = ctx.inputRef(step.datasetId);
      const c = quoteIdent(step.column);
      const t = step.threshold;
      let expr = '';
      if (step.rule === 'iqr') {
        expr = `${c} < (quantile_cont(${c}, 0.25) OVER () - ${t} * (quantile_cont(${c}, 0.75) OVER () - quantile_cont(${c}, 0.25) OVER ())) OR ${c} > (quantile_cont(${c}, 0.75) OVER () + ${t} * (quantile_cont(${c}, 0.75) OVER () - quantile_cont(${c}, 0.25) OVER ()))`;
      } else if (step.rule === 'z') {
        expr = `abs((${c} - avg(${c}) OVER ()) / NULLIF(stddev_samp(${c}) OVER (), 0)) > ${t}`;
      } else {
        expr = `abs(${c} - median(${c}) OVER ()) / NULLIF(1.4826 * median(abs(${c} - median(${c}) OVER ())) OVER (), 0) > ${t}`;
      }
      const projections = [
        ...inSchema.map((col) => quoteIdent(col.name)),
        `(${expr}) AS ${quoteIdent(step.newColumn)}`,
      ];
      return {
        target: step.datasetId,
        sql: `SELECT ${projections.join(', ')} FROM ${ref}`,
        outSchema: [...inSchema, { name: step.newColumn, type: 'boolean', nullable: true }],
      };
    }
    case 'join': {
      const L = ctx.schemas.get(step.left) ?? [];
      const R = ctx.schemas.get(step.right) ?? [];
      const [lSfx, rSfx] = step.suffix ?? ['_x', '_y'];
      const joinKeyLefts = step.on.map((k) => k.left);
      const joinKeyRights = step.on.map((k) => k.right);
      const nameConflicts = new Set<string>();
      for (const l of L) if (R.some((r) => r.name === l.name) && !joinKeyLefts.includes(l.name)) nameConflicts.add(l.name);
      const lProj = L.map((c) =>
        nameConflicts.has(c.name) ? `l.${quoteIdent(c.name)} AS ${quoteIdent(c.name + lSfx)}` : `l.${quoteIdent(c.name)}`,
      );
      const rProj = R.filter((c) => !joinKeyRights.includes(c.name)).map((c) =>
        nameConflicts.has(c.name) ? `r.${quoteIdent(c.name)} AS ${quoteIdent(c.name + rSfx)}` : `r.${quoteIdent(c.name)}`,
      );
      let joinKeyword: string;
      switch (step.how) {
        case 'inner':
          joinKeyword = 'INNER JOIN';
          break;
        case 'left':
          joinKeyword = 'LEFT JOIN';
          break;
        case 'right':
          joinKeyword = 'RIGHT JOIN';
          break;
        case 'full':
          joinKeyword = 'FULL OUTER JOIN';
          break;
        case 'semi':
          joinKeyword = 'SEMI JOIN';
          break;
        case 'anti':
          joinKeyword = 'ANTI JOIN';
          break;
        case 'cross':
          joinKeyword = 'CROSS JOIN';
          break;
      }
      const onClause =
        step.how === 'cross'
          ? ''
          : 'ON ' + step.on.map((k) => `l.${quoteIdent(k.left)} = r.${quoteIdent(k.right)}`).join(' AND ');
      const cols = step.how === 'semi' || step.how === 'anti' ? lProj : [...lProj, ...rProj];
      const sql = `SELECT ${cols.join(', ')} FROM ${ctx.inputRef(step.left)} l ${joinKeyword} ${ctx.inputRef(step.right)} r ${onClause}`;
      const outSchema: ColumnSchema[] =
        step.how === 'semi' || step.how === 'anti'
          ? L.map((c) => ({ ...c, name: nameConflicts.has(c.name) ? c.name + lSfx : c.name }))
          : [
              ...L.map((c) => ({ ...c, name: nameConflicts.has(c.name) ? c.name + lSfx : c.name })),
              ...R.filter((c) => !joinKeyRights.includes(c.name)).map((c) => ({
                ...c,
                name: nameConflicts.has(c.name) ? c.name + rSfx : c.name,
              })),
            ];
      return { target: step.outputId, sql, outSchema };
    }
    case 'union': {
      const inputs = step.inputs.map((id) => ({ id, schema: ctx.schemas.get(id) ?? [] }));
      const firstSchema = inputs[0]?.schema ?? [];
      if (step.strict) {
        const sql = inputs.map(({ id }) => `SELECT * FROM ${ctx.inputRef(id)}`).join(' UNION ALL ');
        return { target: step.outputId, sql, outSchema: firstSchema };
      }
      const allNames = Array.from(new Set(inputs.flatMap((i) => i.schema.map((c) => c.name))));
      const nameToType = new Map<string, ColumnSchema>();
      for (const i of inputs) for (const c of i.schema) if (!nameToType.has(c.name)) nameToType.set(c.name, c);
      const parts = inputs.map(({ id, schema }) => {
        const names = new Set(schema.map((c) => c.name));
        const projections = allNames.map((n) =>
          names.has(n) ? quoteIdent(n) : `CAST(NULL AS ${duckTypeForName(n, nameToType)}) AS ${quoteIdent(n)}`,
        );
        return `SELECT ${projections.join(', ')} FROM ${ctx.inputRef(id)}`;
      });
      const outSchema = allNames.map(
        (n) => nameToType.get(n) ?? ({ name: n, type: 'string', nullable: true } as ColumnSchema),
      );
      return { target: step.outputId, sql: parts.join(' UNION ALL '), outSchema };
    }
    case 'pivotLonger': {
      const inSchema = ctx.schemas.get(step.datasetId) ?? [];
      const idCols = inSchema.filter((c) => !step.columns.includes(c.name));
      const unpivots = step.columns.map((c) => quoteIdent(c));
      const sql = `SELECT ${idCols.map((c) => quoteIdent(c.name)).join(', ')}${idCols.length ? ', ' : ''}${quoteIdent(step.namesTo)}, ${quoteIdent(step.valuesTo)} FROM (SELECT * FROM ${ctx.inputRef(step.datasetId)}) UNPIVOT (${quoteIdent(step.valuesTo)} FOR ${quoteIdent(step.namesTo)} IN (${unpivots.join(', ')}))`;
      const outSchema: ColumnSchema[] = [
        ...idCols,
        { name: step.namesTo, type: 'string', nullable: false },
        { name: step.valuesTo, type: 'double', nullable: true },
      ];
      return { target: step.datasetId, sql, outSchema };
    }
    case 'pivotWider': {
      const inSchema = ctx.schemas.get(step.datasetId) ?? [];
      const idCols = inSchema.filter((c) => c.name !== step.namesFrom && c.name !== step.valuesFrom);
      const sql = `PIVOT (SELECT * FROM ${ctx.inputRef(step.datasetId)}) ON ${quoteIdent(step.namesFrom)} USING first(${quoteIdent(step.valuesFrom)})`;
      return {
        target: step.datasetId,
        sql,
        outSchema: [...idCols, { name: '*pivoted*', type: 'double', nullable: true }],
      };
    }
  }
}

function duckTypeForName(n: string, map: Map<string, ColumnSchema>): string {
  const c = map.get(n);
  if (!c) return 'VARCHAR';
  switch (c.type) {
    case 'integer':
      return 'BIGINT';
    case 'double':
      return 'DOUBLE';
    case 'boolean':
      return 'BOOLEAN';
    case 'date':
      return 'DATE';
    case 'datetime':
      return 'TIMESTAMP';
    case 'time':
      return 'TIME';
    default:
      return 'VARCHAR';
  }
}
