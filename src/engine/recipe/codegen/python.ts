import type { DatasetId } from '../../types';
import { type Recipe, type RecipeStep } from '../types';
import type { CodegenInput } from './sql';

const STR = (s: string) => JSON.stringify(s);
const L = (s: string) => `"${s.replace(/"/g, '\\"')}"`;

function dsName(map: Map<DatasetId, string>, id: DatasetId): string {
  return (map.get(id) ?? id).replace(/[^a-zA-Z0-9_]/g, '_');
}

function one(step: RecipeStep, ds: Map<DatasetId, string>): string {
  switch (step.kind) {
    case 'import':
      return `${dsName(ds, step.datasetId)} = pd.read_csv(${STR(dsName(ds, step.datasetId) + '.csv')})  # TODO: set path`;
    case 'rename': {
      const n = dsName(ds, step.datasetId);
      const body = Object.entries(step.map).map(([k, v]) => `${STR(k)}: ${STR(v)}`).join(', ');
      return `${n} = ${n}.rename(columns={${body}})`;
    }
    case 'bulkRename': {
      const n = dsName(ds, step.datasetId);
      if (step.regex)
        return `${n} = ${n}.rename(columns=lambda c: __import__("re").sub(${STR(step.pattern)}, ${STR(step.replacement)}, c))`;
      return `${n} = ${n}.rename(columns=lambda c: c.replace(${STR(step.pattern)}, ${STR(step.replacement)}))`;
    }
    case 'retype': {
      const n = dsName(ds, step.datasetId);
      const dtype =
        step.to === 'integer'
          ? 'Int64'
          : step.to === 'double'
            ? 'float64'
            : step.to === 'boolean'
              ? 'boolean'
              : step.to === 'date' || step.to === 'datetime'
                ? null
                : 'string';
      if (dtype === null) {
        return `${n}[${L(step.column)}] = pd.to_datetime(${n}[${L(step.column)}], format=${STR(step.format ?? '%Y-%m-%d')}, errors="coerce")`;
      }
      return `${n}[${L(step.column)}] = ${n}[${L(step.column)}].astype(${STR(dtype)})`;
    }
    case 'drop':
      return `${dsName(ds, step.datasetId)} = ${dsName(ds, step.datasetId)}.drop(columns=[${step.columns.map(L).join(', ')}])`;
    case 'select':
      return `${dsName(ds, step.datasetId)} = ${dsName(ds, step.datasetId)}[[${step.columns.map(L).join(', ')}]]`;
    case 'reorder': {
      const n = dsName(ds, step.datasetId);
      return `${n} = ${n}[[${step.order.map(L).join(', ')}] + [c for c in ${n}.columns if c not in [${step.order.map(L).join(', ')}]]]`;
    }
    case 'filter': {
      const n = dsName(ds, step.datasetId);
      return `${n} = ${n}.query(${STR(step.expr)})  # SQL-like; pandas query syntax may need adjustment`;
    }
    case 'sort': {
      const n = dsName(ds, step.datasetId);
      const by = step.by.map((k) => L(k.column)).join(', ');
      const asc = step.by.map((k) => (!k.desc ? 'True' : 'False')).join(', ');
      return `${n} = ${n}.sort_values(by=[${by}], ascending=[${asc}])`;
    }
    case 'derive': {
      const n = dsName(ds, step.datasetId);
      return `${n}[${L(step.newColumn)}] = ${n}.eval(${STR(step.expr)})  # may need rewrite for non-trivial exprs`;
    }
    case 'transform': {
      const n = dsName(ds, step.datasetId);
      const c = `${n}[${L(step.column)}]`;
      const name = step.target === 'overwrite' ? step.column : step.newName ?? `${step.column}_${step.op}`;
      const body = (() => {
        switch (step.op) {
          case 'log':
            return `np.log(${c})`;
          case 'log1p':
            return `np.log1p(${c})`;
          case 'log10':
            return `np.log10(${c})`;
          case 'sqrt':
            return `np.sqrt(${c})`;
          case 'square':
            return `${c} ** 2`;
          case 'reciprocal':
            return `1.0 / ${c}`;
          case 'zscore':
            return `(${c} - ${c}.mean()) / ${c}.std(ddof=1)`;
          case 'minmax':
            return `(${c} - ${c}.min()) / (${c}.max() - ${c}.min())`;
          case 'robust':
            return `(${c} - ${c}.median()) / (${c}.quantile(0.75) - ${c}.quantile(0.25))`;
          case 'winsorize': {
            const lo = (step.params?.pLow as number | undefined) ?? 0.01;
            const hi = (step.params?.pHigh as number | undefined) ?? 0.99;
            return `scipy.stats.mstats.winsorize(${c}, limits=[${lo}, ${1 - hi}])`;
          }
          case 'boxcox': {
            const lam = (step.params?.lambda as number | undefined) ?? 0;
            return `scipy.stats.boxcox(${c}, lmbda=${lam})`;
          }
          case 'yeojohnson':
            return `scipy.stats.yeojohnson(${c})[0]`;
          case 'rankINT':
            return `scipy.stats.norm.ppf((${c}.rank() - 0.375) / (len(${c}) + 0.25))`;
          case 'abs':
            return `${c}.abs()`;
          case 'sign':
            return `np.sign(${c})`;
          case 'round':
            return `${c}.round(${step.params?.digits ?? 0})`;
        }
      })();
      return `${n}[${L(name)}] = ${body}`;
    }
    case 'impute': {
      const n = dsName(ds, step.datasetId);
      const c = `${n}[${L(step.column)}]`;
      switch (step.strategy) {
        case 'dropRow':
          return `${n} = ${n}.dropna(subset=[${L(step.column)}])`;
        case 'constant':
          return `${n}[${L(step.column)}] = ${c}.fillna(${JSON.stringify(step.params?.value ?? '')})`;
        case 'mean':
          return `${n}[${L(step.column)}] = ${c}.fillna(${c}.mean())`;
        case 'median':
          return `${n}[${L(step.column)}] = ${c}.fillna(${c}.median())`;
        case 'mode':
          return `${n}[${L(step.column)}] = ${c}.fillna(${c}.mode().iloc[0])`;
        case 'ffill':
          return `${n}[${L(step.column)}] = ${c}.ffill()`;
        case 'bfill':
          return `${n}[${L(step.column)}] = ${c}.bfill()`;
        case 'groupMean':
        case 'groupMedian': {
          const fn = step.strategy === 'groupMean' ? 'mean' : 'median';
          const grp = ((step.params?.groupBy as string[] | undefined) ?? []).map(L).join(', ');
          return `${n}[${L(step.column)}] = ${n}.groupby([${grp}])[${L(step.column)}].transform(lambda s: s.fillna(s.${fn}()))`;
        }
      }
      return '';
    }
    case 'bin': {
      const n = dsName(ds, step.datasetId);
      const c = `${n}[${L(step.column)}]`;
      if (step.method === 'quantile')
        return `${n}[${L(step.newColumn)}] = pd.qcut(${c}, q=${step.k ?? 4}, labels=False, duplicates="drop")`;
      if (step.method === 'equalwidth')
        return `${n}[${L(step.newColumn)}] = pd.cut(${c}, bins=${step.k ?? 10}, labels=False, include_lowest=True)`;
      return `${n}[${L(step.newColumn)}] = pd.cut(${c}, bins=[${(step.breaks ?? []).join(', ')}], labels=False, include_lowest=True)`;
    }
    case 'dropDuplicates': {
      const n = dsName(ds, step.datasetId);
      return `${n} = ${n}.drop_duplicates(subset=[${step.keys.map(L).join(', ')}], keep=${L(step.keep)})`;
    }
    case 'dropMissing': {
      const n = dsName(ds, step.datasetId);
      const subset = step.columns ? `, subset=[${step.columns.map(L).join(', ')}]` : '';
      return `${n} = ${n}.dropna(how=${L(step.how)}${subset})`;
    }
    case 'dropRows': {
      const n = dsName(ds, step.datasetId);
      return `${n} = ${n}.drop(${n}.index[[${step.indices.join(', ')}]]).reset_index(drop=True)`;
    }
    case 'flagOutliers': {
      const n = dsName(ds, step.datasetId);
      const c = `${n}[${L(step.column)}]`;
      const t = step.threshold;
      const flag =
        step.rule === 'iqr'
          ? `((${c} < ${c}.quantile(0.25) - ${t} * (${c}.quantile(0.75) - ${c}.quantile(0.25))) | (${c} > ${c}.quantile(0.75) + ${t} * (${c}.quantile(0.75) - ${c}.quantile(0.25))))`
          : step.rule === 'z'
            ? `((${c} - ${c}.mean()).abs() / ${c}.std(ddof=1) > ${t})`
            : `((${c} - ${c}.median()).abs() / (1.4826 * (${c} - ${c}.median()).abs().median()) > ${t})`;
      return `${n}[${L(step.newColumn)}] = ${flag}`;
    }
    case 'join': {
      const l = dsName(ds, step.left);
      const r = dsName(ds, step.right);
      const out = dsName(ds, step.outputId);
      const leftOn = step.on.map((k) => L(k.left));
      const rightOn = step.on.map((k) => L(k.right));
      const how = step.how === 'cross' ? 'cross' : step.how === 'semi' || step.how === 'anti' ? 'inner' : step.how;
      const suffix = step.suffix ? `, suffixes=(${L(step.suffix[0])}, ${L(step.suffix[1])})` : '';
      if (step.how === 'cross') return `${out} = ${l}.merge(${r}, how="cross"${suffix})`;
      return `${out} = ${l}.merge(${r}, how=${L(how)}, left_on=[${leftOn.join(', ')}], right_on=[${rightOn.join(', ')}]${suffix})`;
    }
    case 'union': {
      const out = dsName(ds, step.outputId);
      const ins = step.inputs.map((id) => dsName(ds, id)).join(', ');
      return `${out} = pd.concat([${ins}], ignore_index=True, sort=False)`;
    }
    case 'pivotLonger': {
      const n = dsName(ds, step.datasetId);
      return `${n} = ${n}.melt(id_vars=[c for c in ${n}.columns if c not in [${step.columns.map(L).join(', ')}]], value_vars=[${step.columns.map(L).join(', ')}], var_name=${L(step.namesTo)}, value_name=${L(step.valuesTo)})`;
    }
    case 'pivotWider': {
      const n = dsName(ds, step.datasetId);
      return `${n} = ${n}.pivot_table(index=[c for c in ${n}.columns if c not in [${L(step.namesFrom)}, ${L(step.valuesFrom)}]], columns=${L(step.namesFrom)}, values=${L(step.valuesFrom)}).reset_index()`;
    }
    default:
      return `# unsupported step: ${(step as { kind: string }).kind}`;
  }
}

export function toPython(input: CodegenInput): string {
  const lines = [
    '# Generated by Data Cleaning Studio',
    'import pandas as pd',
    'import numpy as np',
    'import scipy.stats',
    '',
  ];
  for (let i = 0; i < input.recipe.steps.length; i++) {
    if (!input.recipe.enabled[i]) continue;
    lines.push(one(input.recipe.steps[i]!, input.datasetNames));
  }
  return lines.join('\n');
}
