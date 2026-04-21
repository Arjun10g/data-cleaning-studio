import type { ColumnType } from '../types';

export function quoteIdent(name: string): string {
  return `"${name.replace(/"/g, '""')}"`;
}

export function quoteLit(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

export function duckTypeOf(t: ColumnType): string {
  switch (t) {
    case 'integer':
      return 'BIGINT';
    case 'double':
      return 'DOUBLE';
    case 'boolean':
      return 'BOOLEAN';
    case 'string':
      return 'VARCHAR';
    case 'categorical':
      return 'VARCHAR';
    case 'date':
      return 'DATE';
    case 'datetime':
      return 'TIMESTAMP';
    case 'time':
      return 'TIME';
  }
}

export function castExpr(col: string, to: ColumnType, format?: string, onError: 'null' | 'keep' | 'abort' = 'null'): string {
  const c = quoteIdent(col);
  if (to === 'date' || to === 'datetime' || to === 'time') {
    const fmt = format ?? (to === 'date' ? '%Y-%m-%d' : to === 'datetime' ? '%Y-%m-%d %H:%M:%S' : '%H:%M:%S');
    const parser = to === 'date' ? 'try_strptime' : to === 'datetime' ? 'try_strptime' : 'try_strptime';
    const base = `${parser}(CAST(${c} AS VARCHAR), ${quoteLit(fmt)})`;
    return to === 'date'
      ? `CAST(${base} AS DATE)`
      : to === 'time'
        ? `CAST(${base} AS TIME)`
        : base;
  }
  const cast = onError === 'abort' ? 'CAST' : 'TRY_CAST';
  return `${cast}(${c} AS ${duckTypeOf(to)})`;
}

export function toSnake(s: string): string {
  return s
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toLowerCase();
}

export function toCamel(s: string): string {
  return toSnake(s).replace(/_([a-z0-9])/g, (_m, c) => c.toUpperCase());
}

export function toKebab(s: string): string {
  return toSnake(s).replace(/_/g, '-');
}

export function toTitle(s: string): string {
  return toSnake(s)
    .split('_')
    .filter(Boolean)
    .map((w) => w[0]!.toUpperCase() + w.slice(1))
    .join(' ');
}
