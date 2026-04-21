import { describe, expect, it } from 'vitest';
import { conditionToSQL, conditionToLabel } from '@/lib/filter/compile';
import type { FilterCondition } from '@/lib/filter/types';

describe('filter compile', () => {
  it('eq numeric renders without quoting', () => {
    const c: FilterCondition = { column: 'price', columnType: 'double', op: 'eq', value: '10' };
    expect(conditionToSQL(c)).toBe('"price" = 10');
  });

  it('eq string quotes and escapes', () => {
    const c: FilterCondition = { column: 'name', columnType: 'string', op: 'eq', value: "O'Brien" };
    expect(conditionToSQL(c)).toBe(`"name" = 'O''Brien'`);
  });

  it('contains maps to LIKE with escaping', () => {
    const c: FilterCondition = {
      column: 'name',
      columnType: 'string',
      op: 'contains',
      value: '50% off_',
    };
    expect(conditionToSQL(c)).toBe(`"name" LIKE '%50\\% off\\_%' ESCAPE '\\'`);
  });

  it('regex uses regexp_matches', () => {
    const c: FilterCondition = { column: 'sku', columnType: 'string', op: 'regex', value: '^AB[0-9]+' };
    expect(conditionToSQL(c)).toBe(`regexp_matches(CAST("sku" AS VARCHAR), '^AB[0-9]+')`);
  });

  it('regex case-insensitive flag', () => {
    const c: FilterCondition = {
      column: 'sku',
      columnType: 'string',
      op: 'regex',
      value: 'abc',
      caseInsensitive: true,
    };
    expect(conditionToSQL(c)).toContain("'i'");
  });

  it('between renders both bounds', () => {
    const c: FilterCondition = { column: 'x', columnType: 'integer', op: 'between', lo: '5', hi: '10' };
    expect(conditionToSQL(c)).toBe('"x" BETWEEN 5 AND 10');
  });

  it('in quotes strings', () => {
    const c: FilterCondition = {
      column: 'category',
      columnType: 'string',
      op: 'in',
      values: ['A', 'B', 'C'],
    };
    expect(conditionToSQL(c)).toBe(`"category" IN ('A', 'B', 'C')`);
  });

  it('case-insensitive eq lowers both sides', () => {
    const c: FilterCondition = {
      column: 'name',
      columnType: 'string',
      op: 'eq',
      value: 'ALICE',
      caseInsensitive: true,
    };
    expect(conditionToSQL(c)).toBe(`lower("name") = 'alice'`);
  });

  it('negate wraps with NOT', () => {
    const c: FilterCondition = { column: 'x', columnType: 'integer', op: 'eq', value: '0', negate: true };
    expect(conditionToSQL(c)).toBe('NOT ("x" = 0)');
  });

  it('is null / is not null', () => {
    expect(conditionToSQL({ column: 'x', op: 'isNull' })).toBe('"x" IS NULL');
    expect(conditionToSQL({ column: 'x', op: 'isNotNull' })).toBe('"x" IS NOT NULL');
  });

  it('empty IN degrades to FALSE', () => {
    expect(conditionToSQL({ column: 'x', op: 'in', values: [] })).toBe('FALSE');
  });

  it('label is human-readable', () => {
    expect(conditionToLabel({ column: 'price', columnType: 'double', op: 'gt', value: '10' })).toBe('price > 10');
  });
});
