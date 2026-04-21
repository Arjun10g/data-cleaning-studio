import { describe, expect, it } from 'vitest';
import { compileStep, type CompileCtx } from '@/engine/recipe/compile';
import type { ColumnSchema } from '@/engine/types';
import type { RecipeStep } from '@/engine/recipe/types';

const baseSchema: ColumnSchema[] = [
  { name: 'a', type: 'integer', nullable: false },
  { name: 'b', type: 'double', nullable: true },
  { name: 'name', type: 'string', nullable: true },
];

function ctx(): CompileCtx {
  return {
    schemas: new Map([['d1', baseSchema]]),
    inputRef: () => '"raw_d1"',
  };
}

describe('compileStep', () => {
  it('compiles rename', () => {
    const s: RecipeStep = { kind: 'rename', datasetId: 'd1', map: { a: 'aa' } };
    const r = compileStep(s, ctx());
    expect(r.sql).toContain('"a" AS "aa"');
    expect(r.outSchema.find((c) => c.name === 'aa')).toBeDefined();
  });

  it('compiles retype', () => {
    const s: RecipeStep = { kind: 'retype', datasetId: 'd1', column: 'a', to: 'double' };
    const r = compileStep(s, ctx());
    expect(r.sql).toContain('TRY_CAST("a" AS DOUBLE) AS "a"');
    expect(r.outSchema.find((c) => c.name === 'a')?.type).toBe('double');
  });

  it('compiles drop', () => {
    const s: RecipeStep = { kind: 'drop', datasetId: 'd1', columns: ['b'] };
    const r = compileStep(s, ctx());
    expect(r.sql).not.toContain('"b"');
    expect(r.outSchema.map((c) => c.name)).toEqual(['a', 'name']);
  });

  it('compiles filter', () => {
    const s: RecipeStep = { kind: 'filter', datasetId: 'd1', expr: '"a" > 10' };
    const r = compileStep(s, ctx());
    expect(r.sql).toContain('WHERE "a" > 10');
  });

  it('compiles transform with new column', () => {
    const s: RecipeStep = {
      kind: 'transform',
      datasetId: 'd1',
      column: 'b',
      op: 'log',
      target: 'new',
    };
    const r = compileStep(s, ctx());
    expect(r.sql).toContain('ln(');
    expect(r.sql).toContain('AS "b_log"');
  });

  it('compiles winsorize with params', () => {
    const s: RecipeStep = {
      kind: 'transform',
      datasetId: 'd1',
      column: 'b',
      op: 'winsorize',
      target: 'overwrite',
      params: { pLow: 0.05, pHigh: 0.95 },
    };
    const r = compileStep(s, ctx());
    expect(r.sql).toContain('0.95');
    expect(r.sql).toContain('0.05');
  });

  it('compiles flagOutliers (iqr)', () => {
    const s: RecipeStep = {
      kind: 'flagOutliers',
      datasetId: 'd1',
      column: 'b',
      rule: 'iqr',
      threshold: 1.5,
      newColumn: 'b_outlier',
    };
    const r = compileStep(s, ctx());
    expect(r.sql).toContain('"b_outlier"');
    expect(r.outSchema.find((c) => c.name === 'b_outlier')?.type).toBe('boolean');
  });

  it('compiles join inner', () => {
    const inputs = new Map([
      ['l', [{ name: 'k', type: 'integer', nullable: false }, { name: 'x', type: 'double', nullable: true }] as ColumnSchema[]],
      ['r', [{ name: 'k', type: 'integer', nullable: false }, { name: 'y', type: 'double', nullable: true }] as ColumnSchema[]],
    ]);
    const s: RecipeStep = {
      kind: 'join',
      outputId: 'o',
      left: 'l',
      right: 'r',
      how: 'inner',
      on: [{ left: 'k', right: 'k' }],
    };
    const c: CompileCtx = { schemas: inputs, inputRef: (id) => `"raw_${id}"` };
    const res = compileStep(s, c);
    expect(res.sql).toContain('INNER JOIN');
    expect(res.outSchema.find((col) => col.name === 'x')).toBeDefined();
    expect(res.outSchema.find((col) => col.name === 'y')).toBeDefined();
  });

  it('compiles dropRows with position filter', () => {
    const s: RecipeStep = { kind: 'dropRows', datasetId: 'd1', indices: [0, 1, 4] };
    const r = compileStep(s, ctx());
    expect(r.sql).toContain('row_number()');
    expect(r.sql).toContain('NOT IN (0, 1, 4)');
    expect(r.outSchema).toEqual(baseSchema);
  });

  it('compiles bulkRename with regex', () => {
    const s: RecipeStep = {
      kind: 'bulkRename',
      datasetId: 'd1',
      pattern: '^a',
      replacement: 'alpha_',
      regex: true,
      scope: 'all',
    };
    const r = compileStep(s, ctx());
    expect(r.outSchema.find((c) => c.name === 'alpha_')).toBeDefined();
  });
});
