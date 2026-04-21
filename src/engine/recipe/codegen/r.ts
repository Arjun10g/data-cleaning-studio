import type { DatasetId } from '../../types';
import { stepTargetId, type Recipe, type RecipeStep } from '../types';
import type { CodegenInput } from './sql';

const Q = (s: string) => '`' + s.replace(/`/g, '\\`') + '`';
const STR = (s: string) => JSON.stringify(s);

function dsName(map: Map<DatasetId, string>, id: DatasetId): string {
  return (map.get(id) ?? id).replace(/[^a-zA-Z0-9_]/g, '_');
}

function one(step: RecipeStep, ds: Map<DatasetId, string>): string {
  switch (step.kind) {
    case 'import': {
      const n = dsName(ds, step.datasetId);
      return `${n} <- readr::read_csv(${STR(n + '.csv')})  # TODO: set path`;
    }
    case 'rename': {
      const n = dsName(ds, step.datasetId);
      const body = Object.entries(step.map)
        .map(([from, to]) => `${Q(to)} = ${Q(from)}`)
        .join(', ');
      return `${n} <- ${n} |> dplyr::rename(${body})`;
    }
    case 'bulkRename': {
      const n = dsName(ds, step.datasetId);
      const pat = STR(step.pattern);
      const rep = STR(step.replacement);
      const fn = step.regex
        ? `stringr::str_replace_all(., ${pat}, ${rep})`
        : `stringr::str_replace_all(., stringr::fixed(${pat}), ${rep})`;
      return `${n} <- ${n} |> dplyr::rename_with(~ ${fn})`;
    }
    case 'retype': {
      const n = dsName(ds, step.datasetId);
      const fn =
        step.to === 'integer'
          ? 'as.integer'
          : step.to === 'double'
            ? 'as.numeric'
            : step.to === 'boolean'
              ? 'as.logical'
              : step.to === 'date'
                ? `function(x) as.Date(x, format = ${STR(step.format ?? '%Y-%m-%d')})`
                : step.to === 'datetime'
                  ? `function(x) as.POSIXct(x, format = ${STR(step.format ?? '%Y-%m-%d %H:%M:%S')})`
                  : 'as.character';
      return `${n} <- ${n} |> dplyr::mutate(${Q(step.column)} = (${fn})(${Q(step.column)}))`;
    }
    case 'drop': {
      const n = dsName(ds, step.datasetId);
      return `${n} <- ${n} |> dplyr::select(-c(${step.columns.map(Q).join(', ')}))`;
    }
    case 'select': {
      const n = dsName(ds, step.datasetId);
      return `${n} <- ${n} |> dplyr::select(${step.columns.map(Q).join(', ')})`;
    }
    case 'reorder': {
      const n = dsName(ds, step.datasetId);
      return `${n} <- ${n} |> dplyr::relocate(${step.order.map(Q).join(', ')})`;
    }
    case 'filter': {
      const n = dsName(ds, step.datasetId);
      return `${n} <- ${n} |> dplyr::filter(${step.expr})  # SQL-ish expression; may need adjustment`;
    }
    case 'sort': {
      const n = dsName(ds, step.datasetId);
      const by = step.by.map((k) => (k.desc ? `dplyr::desc(${Q(k.column)})` : Q(k.column))).join(', ');
      return `${n} <- ${n} |> dplyr::arrange(${by})`;
    }
    case 'derive': {
      const n = dsName(ds, step.datasetId);
      return `${n} <- ${n} |> dplyr::mutate(${Q(step.newColumn)} = ${step.expr})`;
    }
    case 'transform': {
      const n = dsName(ds, step.datasetId);
      const col = Q(step.column);
      const name = step.target === 'overwrite' ? col : Q(step.newName ?? `${step.column}_${step.op}`);
      const body = (() => {
        switch (step.op) {
          case 'log':
            return `log(${col})`;
          case 'log1p':
            return `log1p(${col})`;
          case 'log10':
            return `log10(${col})`;
          case 'sqrt':
            return `sqrt(${col})`;
          case 'square':
            return `${col}^2`;
          case 'reciprocal':
            return `1 / ${col}`;
          case 'zscore':
            return `as.numeric(scale(${col}))`;
          case 'minmax':
            return `(${col} - min(${col}, na.rm=TRUE)) / (max(${col}, na.rm=TRUE) - min(${col}, na.rm=TRUE))`;
          case 'robust':
            return `(${col} - median(${col}, na.rm=TRUE)) / IQR(${col}, na.rm=TRUE)`;
          case 'winsorize': {
            const lo = (step.params?.pLow as number | undefined) ?? 0.01;
            const hi = (step.params?.pHigh as number | undefined) ?? 0.99;
            return `DescTools::Winsorize(${col}, probs = c(${lo}, ${hi}), na.rm = TRUE)`;
          }
          case 'boxcox': {
            const lam = (step.params?.lambda as number | undefined) ?? 0;
            return `if (${lam} == 0) log(${col}) else (${col}^${lam} - 1) / ${lam}`;
          }
          case 'yeojohnson':
            return `bestNormalize::yeojohnson(${col})$x.t`;
          case 'rankINT':
            return `RNOmni::RankNorm(${col})`;
          case 'abs':
            return `abs(${col})`;
          case 'sign':
            return `sign(${col})`;
          case 'round':
            return `round(${col}, ${step.params?.digits ?? 0})`;
        }
      })();
      return `${n} <- ${n} |> dplyr::mutate(${name} = ${body})`;
    }
    case 'impute': {
      const n = dsName(ds, step.datasetId);
      const col = Q(step.column);
      switch (step.strategy) {
        case 'dropRow':
          return `${n} <- ${n} |> tidyr::drop_na(${col})`;
        case 'constant':
          return `${n} <- ${n} |> tidyr::replace_na(list(${col} = ${JSON.stringify(step.params?.value ?? '')}))`;
        case 'mean':
          return `${n} <- ${n} |> dplyr::mutate(${col} = ifelse(is.na(${col}), mean(${col}, na.rm=TRUE), ${col}))`;
        case 'median':
          return `${n} <- ${n} |> dplyr::mutate(${col} = ifelse(is.na(${col}), median(${col}, na.rm=TRUE), ${col}))`;
        case 'mode':
          return `${n} <- ${n} |> dplyr::mutate(${col} = ifelse(is.na(${col}), names(sort(table(${col}), decreasing=TRUE))[1], ${col}))`;
        case 'ffill':
          return `${n} <- ${n} |> tidyr::fill(${col}, .direction = "down")`;
        case 'bfill':
          return `${n} <- ${n} |> tidyr::fill(${col}, .direction = "up")`;
        case 'groupMean':
        case 'groupMedian': {
          const fn = step.strategy === 'groupMean' ? 'mean' : 'median';
          const grp = ((step.params?.groupBy as string[] | undefined) ?? []).map(Q).join(', ');
          return `${n} <- ${n} |> dplyr::group_by(${grp}) |> dplyr::mutate(${col} = ifelse(is.na(${col}), ${fn}(${col}, na.rm=TRUE), ${col})) |> dplyr::ungroup()`;
        }
      }
      return '';
    }
    case 'bin': {
      const n = dsName(ds, step.datasetId);
      const col = Q(step.column);
      if (step.method === 'quantile')
        return `${n} <- ${n} |> dplyr::mutate(${Q(step.newColumn)} = dplyr::ntile(${col}, ${step.k ?? 4}))`;
      if (step.method === 'equalwidth')
        return `${n} <- ${n} |> dplyr::mutate(${Q(step.newColumn)} = cut(${col}, breaks = ${step.k ?? 10}, labels = FALSE, include.lowest = TRUE))`;
      return `${n} <- ${n} |> dplyr::mutate(${Q(step.newColumn)} = cut(${col}, breaks = c(${(step.breaks ?? []).join(', ')}), labels = FALSE, include.lowest = TRUE))`;
    }
    case 'dropDuplicates': {
      const n = dsName(ds, step.datasetId);
      const keep = step.keep === 'last' ? '.keep_all = TRUE, fromLast = TRUE' : '.keep_all = TRUE';
      return `${n} <- ${n} |> dplyr::distinct(${step.keys.map(Q).join(', ')}, ${keep})`;
    }
    case 'dropMissing': {
      const n = dsName(ds, step.datasetId);
      const cols = (step.columns ?? []).map(Q).join(', ');
      if (step.how === 'any') return `${n} <- ${n} |> tidyr::drop_na(${cols})`;
      return `${n} <- ${n} |> dplyr::filter(!dplyr::if_all(c(${cols}), is.na))`;
    }
    case 'dropRows': {
      const n = dsName(ds, step.datasetId);
      const oneBased = step.indices.map((i) => i + 1).join(', ');
      return `${n} <- ${n} |> dplyr::slice(-c(${oneBased}))`;
    }
    case 'flagOutliers': {
      const n = dsName(ds, step.datasetId);
      const col = Q(step.column);
      const t = step.threshold;
      const flag =
        step.rule === 'iqr'
          ? `(${col} < quantile(${col}, 0.25, na.rm=TRUE) - ${t} * IQR(${col}, na.rm=TRUE)) | (${col} > quantile(${col}, 0.75, na.rm=TRUE) + ${t} * IQR(${col}, na.rm=TRUE))`
          : step.rule === 'z'
            ? `abs(scale(${col})) > ${t}`
            : `abs(${col} - median(${col}, na.rm=TRUE)) / (1.4826 * mad(${col}, na.rm=TRUE)) > ${t}`;
      return `${n} <- ${n} |> dplyr::mutate(${Q(step.newColumn)} = ${flag})`;
    }
    case 'join': {
      const l = dsName(ds, step.left);
      const r = dsName(ds, step.right);
      const out = dsName(ds, step.outputId);
      const by = step.on.map((k) => `${Q(k.left)} = ${Q(k.right)}`).join(', ');
      const fn = step.how === 'cross' ? 'dplyr::cross_join' : `dplyr::${step.how}_join`;
      const suffix = step.suffix ? `, suffix = c("${step.suffix[0]}", "${step.suffix[1]}")` : '';
      return step.how === 'cross'
        ? `${out} <- ${fn}(${l}, ${r})`
        : `${out} <- ${fn}(${l}, ${r}, by = c(${by})${suffix})`;
    }
    case 'union': {
      const out = dsName(ds, step.outputId);
      const ins = step.inputs.map((id) => dsName(ds, id)).join(', ');
      return step.strict ? `${out} <- dplyr::bind_rows(${ins})` : `${out} <- dplyr::bind_rows(${ins})`;
    }
    case 'pivotLonger': {
      const n = dsName(ds, step.datasetId);
      return `${n} <- ${n} |> tidyr::pivot_longer(cols = c(${step.columns.map(Q).join(', ')}), names_to = ${STR(step.namesTo)}, values_to = ${STR(step.valuesTo)})`;
    }
    case 'pivotWider': {
      const n = dsName(ds, step.datasetId);
      return `${n} <- ${n} |> tidyr::pivot_wider(names_from = ${Q(step.namesFrom)}, values_from = ${Q(step.valuesFrom)})`;
    }
    default:
      return `# unsupported step: ${(step as { kind: string }).kind}`;
  }
}

export function toR(input: CodegenInput): string {
  const lines = [
    '# Generated by Data Cleaning Studio',
    'library(dplyr)',
    'library(tidyr)',
    'library(readr)',
    'library(stringr)',
    '',
  ];
  for (let i = 0; i < input.recipe.steps.length; i++) {
    if (!input.recipe.enabled[i]) continue;
    lines.push(one(input.recipe.steps[i]!, input.datasetNames));
  }
  return lines.join('\n');
}
