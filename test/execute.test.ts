import { describe, expect, it } from 'vitest';
import { compileRecipe, currentViewName, baseViewName } from '@/engine/recipe/execute';
import type { Recipe } from '@/engine/recipe/types';
import type { ColumnSchema } from '@/engine/types';

describe('compileRecipe', () => {
  it('produces a view per enabled step plus a current_ alias', () => {
    const schemas = new Map<string, ColumnSchema[]>([
      ['d1', [{ name: 'x', type: 'double', nullable: true }]],
    ]);
    const recipe: Recipe = {
      version: 1,
      enabled: [true, true],
      steps: [
        { kind: 'filter', datasetId: 'd1', expr: '"x" > 0' },
        { kind: 'transform', datasetId: 'd1', column: 'x', op: 'log', target: 'new' },
      ],
    };
    const pipelines = compileRecipe(recipe, schemas);
    expect(pipelines).toHaveLength(1);
    const p = pipelines[0]!;
    // 2 step views + 1 current alias
    expect(p.views).toHaveLength(3);
    expect(p.views.at(-1)!.name).toBe(currentViewName('d1'));
  });

  it('skips disabled steps', () => {
    const schemas = new Map<string, ColumnSchema[]>([
      ['d1', [{ name: 'x', type: 'double', nullable: true }]],
    ]);
    const recipe: Recipe = {
      version: 1,
      enabled: [false],
      steps: [{ kind: 'filter', datasetId: 'd1', expr: '"x" > 0' }],
    };
    const pipelines = compileRecipe(recipe, schemas);
    expect(pipelines).toHaveLength(0);
  });

  it('base view name uses raw_ prefix', () => {
    expect(baseViewName('abc')).toBe('raw_abc');
  });
});
