import { describe, expect, it } from 'vitest';
import { toR, toPython, toSQL } from '@/engine/recipe/codegen';
import type { Recipe } from '@/engine/recipe/types';
import type { ColumnSchema } from '@/engine/types';

const schema: ColumnSchema[] = [
  { name: 'price', type: 'double', nullable: true },
  { name: 'category', type: 'string', nullable: true },
];

function fixture(): Parameters<typeof toR>[0] {
  const recipe: Recipe = {
    version: 1,
    enabled: [true, true, true, true],
    steps: [
      { kind: 'import', datasetId: 'd1' },
      { kind: 'rename', datasetId: 'd1', map: { price: 'unit_price' } },
      {
        kind: 'transform',
        datasetId: 'd1',
        column: 'unit_price',
        op: 'log',
        target: 'new',
      },
      { kind: 'filter', datasetId: 'd1', expr: '"unit_price" > 0' },
    ],
  };
  return {
    recipe,
    datasetNames: new Map([['d1', 'sales']]),
    rawSchemas: new Map([['d1', schema]]),
  };
}

describe('codegen', () => {
  it('R produces dplyr calls', () => {
    const src = toR(fixture());
    expect(src).toContain('dplyr::rename');
    expect(src).toContain('dplyr::mutate');
    expect(src).toContain('dplyr::filter');
  });

  it('Python produces pandas calls', () => {
    const src = toPython(fixture());
    expect(src).toContain('import pandas as pd');
    expect(src).toContain('.rename(columns=');
    expect(src).toContain('np.log');
    expect(src).toContain('.query(');
  });

  it('SQL produces CREATE VIEW per step', () => {
    const src = toSQL(fixture());
    expect(src).toContain('CREATE OR REPLACE VIEW');
    expect(src).toContain('ln(');
    expect(src).toContain('"unit_price_log"');
  });
});
