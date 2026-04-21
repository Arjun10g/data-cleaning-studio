import type { ColumnType, DatasetId, ImportOpts } from '../types';

export type TransformOp =
  | 'log'
  | 'log1p'
  | 'log10'
  | 'sqrt'
  | 'square'
  | 'reciprocal'
  | 'zscore'
  | 'minmax'
  | 'robust'
  | 'winsorize'
  | 'boxcox'
  | 'yeojohnson'
  | 'rankINT'
  | 'abs'
  | 'sign'
  | 'round';

export type ImputeStrategy =
  | 'dropRow'
  | 'constant'
  | 'mean'
  | 'median'
  | 'mode'
  | 'ffill'
  | 'bfill'
  | 'groupMedian'
  | 'groupMean';

export type JoinType = 'inner' | 'left' | 'right' | 'full' | 'semi' | 'anti' | 'cross';

export interface SortKey {
  column: string;
  desc: boolean;
}

export interface JoinKey {
  left: string;
  right: string;
}

export type RecipeStep =
  | { kind: 'import'; datasetId: DatasetId; opts?: ImportOpts }
  | { kind: 'rename'; datasetId: DatasetId; map: Record<string, string> }
  | {
      kind: 'bulkRename';
      datasetId: DatasetId;
      pattern: string;
      replacement: string;
      regex: boolean;
      scope: 'all' | 'selected';
      columns?: string[];
      caseMode?: 'none' | 'snake' | 'camel' | 'kebab' | 'title' | 'upper' | 'lower';
      trim?: boolean;
      prefixAdd?: string;
      suffixAdd?: string;
      prefixStrip?: string;
      suffixStrip?: string;
    }
  | { kind: 'retype'; datasetId: DatasetId; column: string; to: ColumnType; format?: string; onError?: 'null' | 'keep' | 'abort' }
  | { kind: 'setLevels'; datasetId: DatasetId; column: string; levels: string[]; ordered: boolean }
  | { kind: 'renameLevel'; datasetId: DatasetId; column: string; from: string; to: string }
  | { kind: 'drop'; datasetId: DatasetId; columns: string[] }
  | { kind: 'select'; datasetId: DatasetId; columns: string[] }
  | { kind: 'reorder'; datasetId: DatasetId; order: string[] }
  | { kind: 'filter'; datasetId: DatasetId; expr: string; label?: string; condition?: import('@/lib/filter/types').FilterCondition }
  | { kind: 'sort'; datasetId: DatasetId; by: SortKey[] }
  | { kind: 'derive'; datasetId: DatasetId; newColumn: string; expr: string; type?: ColumnType }
  | {
      kind: 'transform';
      datasetId: DatasetId;
      column: string;
      op: TransformOp;
      params?: Record<string, unknown>;
      target: 'new' | 'overwrite';
      newName?: string;
    }
  | {
      kind: 'impute';
      datasetId: DatasetId;
      column: string;
      strategy: ImputeStrategy;
      params?: Record<string, unknown>;
    }
  | {
      kind: 'bin';
      datasetId: DatasetId;
      column: string;
      method: 'quantile' | 'equalwidth' | 'custom';
      k?: number;
      breaks?: number[];
      newColumn: string;
    }
  | { kind: 'dropDuplicates'; datasetId: DatasetId; keys: string[]; keep: 'first' | 'last' }
  | { kind: 'dropMissing'; datasetId: DatasetId; columns?: string[]; how: 'any' | 'all' }
  /** Drop rows by 0-based position within the current-view ordering. */
  | { kind: 'dropRows'; datasetId: DatasetId; indices: number[]; label?: string }
  | {
      kind: 'flagOutliers';
      datasetId: DatasetId;
      column: string;
      rule: 'iqr' | 'z' | 'mad';
      threshold: number;
      newColumn: string;
    }
  | {
      kind: 'join';
      outputId: DatasetId;
      left: DatasetId;
      right: DatasetId;
      how: JoinType;
      on: JoinKey[];
      suffix?: [string, string];
    }
  | { kind: 'union'; outputId: DatasetId; inputs: DatasetId[]; strict: boolean }
  | {
      kind: 'pivotLonger';
      datasetId: DatasetId;
      columns: string[];
      namesTo: string;
      valuesTo: string;
    }
  | {
      kind: 'pivotWider';
      datasetId: DatasetId;
      namesFrom: string;
      valuesFrom: string;
    };

export type RecipeStepKind = RecipeStep['kind'];

export interface Recipe {
  version: 1;
  steps: RecipeStep[];
  enabled: boolean[];
}

export function newRecipe(): Recipe {
  return { version: 1, steps: [], enabled: [] };
}

export function isProducerStep(
  step: RecipeStep,
): step is Extract<RecipeStep, { outputId: DatasetId }> {
  return step.kind === 'join' || step.kind === 'union';
}

export function stepDatasetIds(step: RecipeStep): DatasetId[] {
  if (step.kind === 'join') return [step.left, step.right, step.outputId];
  if (step.kind === 'union') return [...step.inputs, step.outputId];
  return [step.datasetId];
}

export function stepTargetId(step: RecipeStep): DatasetId {
  if (step.kind === 'join' || step.kind === 'union') return step.outputId;
  return step.datasetId;
}
