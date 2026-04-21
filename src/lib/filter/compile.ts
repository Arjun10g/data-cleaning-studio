import { quoteIdent, quoteLit } from '@/engine/recipe/sqlUtils';
import type { FilterCondition } from './types';

function valueLit(raw: string | undefined, isNumeric: boolean): string {
  if (raw === undefined) return 'NULL';
  if (isNumeric) {
    const n = Number(raw);
    if (Number.isFinite(n)) return String(n);
    return quoteLit(raw);
  }
  return quoteLit(raw);
}

function escapeLike(s: string): string {
  return s.replace(/([\\%_])/g, '\\$1');
}

function boolLit(raw: string | undefined): string {
  if (raw === undefined) return 'NULL';
  const t = raw.trim().toLowerCase();
  if (t === 'true' || t === '1' || t === 'yes') return 'TRUE';
  if (t === 'false' || t === '0' || t === 'no') return 'FALSE';
  return quoteLit(raw);
}

export function conditionToSQL(cond: FilterCondition): string {
  const col = quoteIdent(cond.column);
  const isNumeric = cond.columnType === 'integer' || cond.columnType === 'double';
  const isBool = cond.columnType === 'boolean';
  const isDate = cond.columnType === 'date' || cond.columnType === 'datetime' || cond.columnType === 'time';
  const lit = (v?: string) => (isBool ? boolLit(v) : valueLit(v, isNumeric || isDate));
  const colExpr = cond.caseInsensitive && !isNumeric && !isBool ? `lower(${col})` : col;
  const valCI = (v: string) => (cond.caseInsensitive && !isNumeric && !isBool ? v.toLowerCase() : v);

  let sql: string;
  switch (cond.op) {
    case 'eq':
      sql = `${colExpr} = ${lit(valCI(cond.value ?? ''))}`;
      break;
    case 'ne':
      sql = `${colExpr} <> ${lit(valCI(cond.value ?? ''))}`;
      break;
    case 'lt':
      sql = `${col} < ${lit(cond.value)}`;
      break;
    case 'le':
      sql = `${col} <= ${lit(cond.value)}`;
      break;
    case 'gt':
      sql = `${col} > ${lit(cond.value)}`;
      break;
    case 'ge':
      sql = `${col} >= ${lit(cond.value)}`;
      break;
    case 'contains':
      sql = `${colExpr} LIKE ${quoteLit('%' + escapeLike(valCI(cond.value ?? '')) + '%')} ESCAPE '\\'`;
      break;
    case 'notContains':
      sql = `${colExpr} NOT LIKE ${quoteLit('%' + escapeLike(valCI(cond.value ?? '')) + '%')} ESCAPE '\\'`;
      break;
    case 'startsWith':
      sql = `${colExpr} LIKE ${quoteLit(escapeLike(valCI(cond.value ?? '')) + '%')} ESCAPE '\\'`;
      break;
    case 'endsWith':
      sql = `${colExpr} LIKE ${quoteLit('%' + escapeLike(valCI(cond.value ?? '')))} ESCAPE '\\'`;
      break;
    case 'regex': {
      const flags = cond.caseInsensitive ? ", 'i'" : '';
      sql = `regexp_matches(CAST(${col} AS VARCHAR), ${quoteLit(cond.value ?? '')}${flags})`;
      break;
    }
    case 'notRegex': {
      const flags = cond.caseInsensitive ? ", 'i'" : '';
      sql = `NOT regexp_matches(CAST(${col} AS VARCHAR), ${quoteLit(cond.value ?? '')}${flags})`;
      break;
    }
    case 'isNull':
      sql = `${col} IS NULL`;
      break;
    case 'isNotNull':
      sql = `${col} IS NOT NULL`;
      break;
    case 'in': {
      const vals = (cond.values ?? []).map((v) => lit(valCI(v)));
      sql = vals.length ? `${colExpr} IN (${vals.join(', ')})` : 'FALSE';
      break;
    }
    case 'notIn': {
      const vals = (cond.values ?? []).map((v) => lit(valCI(v)));
      sql = vals.length ? `${colExpr} NOT IN (${vals.join(', ')})` : 'TRUE';
      break;
    }
    case 'between':
      sql = `${col} BETWEEN ${lit(cond.lo)} AND ${lit(cond.hi)}`;
      break;
  }
  return cond.negate ? `NOT (${sql})` : sql;
}

export function conditionToLabel(cond: FilterCondition): string {
  const ci = cond.caseInsensitive ? ' (i)' : '';
  const val = () => cond.value ?? '';
  switch (cond.op) {
    case 'eq':
      return `${cond.column} = ${val()}${ci}`;
    case 'ne':
      return `${cond.column} ≠ ${val()}${ci}`;
    case 'lt':
      return `${cond.column} < ${val()}`;
    case 'le':
      return `${cond.column} ≤ ${val()}`;
    case 'gt':
      return `${cond.column} > ${val()}`;
    case 'ge':
      return `${cond.column} ≥ ${val()}`;
    case 'contains':
      return `${cond.column} ⊇ "${val()}"${ci}`;
    case 'notContains':
      return `${cond.column} ⊉ "${val()}"${ci}`;
    case 'startsWith':
      return `${cond.column} ^= "${val()}"${ci}`;
    case 'endsWith':
      return `${cond.column} $= "${val()}"${ci}`;
    case 'regex':
      return `${cond.column} ~ /${val()}/${ci ? 'i' : ''}`;
    case 'notRegex':
      return `${cond.column} !~ /${val()}/${ci ? 'i' : ''}`;
    case 'isNull':
      return `${cond.column} is null`;
    case 'isNotNull':
      return `${cond.column} is not null`;
    case 'in':
      return `${cond.column} ∈ {${(cond.values ?? []).slice(0, 3).join(', ')}${(cond.values ?? []).length > 3 ? ', …' : ''}}${ci}`;
    case 'notIn':
      return `${cond.column} ∉ {${(cond.values ?? []).slice(0, 3).join(', ')}${(cond.values ?? []).length > 3 ? ', …' : ''}}${ci}`;
    case 'between':
      return `${cond.column} ∈ [${cond.lo ?? ''}, ${cond.hi ?? ''}]`;
  }
}
