import type { RecipeStep } from '@/engine/recipe/types';

export function stepLabel(step: RecipeStep): string {
  switch (step.kind) {
    case 'import':
      return 'Import';
    case 'rename':
      return `Rename ${Object.keys(step.map).length}`;
    case 'bulkRename':
      return `Bulk rename${step.pattern ? ` (${step.pattern})` : ''}`;
    case 'retype':
      return `${step.column} → ${step.to}`;
    case 'setLevels':
      return `Levels: ${step.column}`;
    case 'renameLevel':
      return `${step.column}: ${step.from} → ${step.to}`;
    case 'drop':
      return `Drop ${step.columns.length}`;
    case 'select':
      return `Select ${step.columns.length}`;
    case 'reorder':
      return `Reorder`;
    case 'filter':
      return step.label ?? step.expr.slice(0, 30);
    case 'sort':
      return `Sort ${step.by.map((k) => k.column).join(', ')}`;
    case 'derive':
      return `+${step.newColumn}`;
    case 'transform':
      return `${step.op}(${step.column})`;
    case 'impute':
      return `Impute ${step.column} / ${step.strategy}`;
    case 'bin':
      return `Bin ${step.column}`;
    case 'dropDuplicates':
      return `Dedup ${step.keys.join(', ')}`;
    case 'dropMissing':
      return `Drop missing ${step.how}`;
    case 'dropRows':
      return step.label ?? `Drop ${step.indices.length} row${step.indices.length === 1 ? '' : 's'}`;
    case 'flagOutliers':
      return `Outliers ${step.column} (${step.rule})`;
    case 'join':
      return `${step.how} join`;
    case 'union':
      return `Union ×${step.inputs.length}`;
    case 'pivotLonger':
      return `Pivot longer`;
    case 'pivotWider':
      return `Pivot wider`;
  }
}
