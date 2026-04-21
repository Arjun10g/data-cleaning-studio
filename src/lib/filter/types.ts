import type { ColumnType } from '@/engine/types';

export type FilterOp =
  | 'eq'
  | 'ne'
  | 'lt'
  | 'le'
  | 'gt'
  | 'ge'
  | 'contains'
  | 'notContains'
  | 'startsWith'
  | 'endsWith'
  | 'regex'
  | 'notRegex'
  | 'isNull'
  | 'isNotNull'
  | 'in'
  | 'notIn'
  | 'between';

export interface FilterCondition {
  column: string;
  columnType?: ColumnType;
  op: FilterOp;
  value?: string;
  values?: string[];
  lo?: string;
  hi?: string;
  caseInsensitive?: boolean;
  negate?: boolean;
}

export const OP_LABELS: Record<FilterOp, string> = {
  eq: '=',
  ne: '≠',
  lt: '<',
  le: '≤',
  gt: '>',
  ge: '≥',
  contains: 'contains',
  notContains: 'does not contain',
  startsWith: 'starts with',
  endsWith: 'ends with',
  regex: 'matches regex',
  notRegex: 'does not match regex',
  isNull: 'is null',
  isNotNull: 'is not null',
  in: 'in',
  notIn: 'not in',
  between: 'between',
};

export function opsForType(t?: ColumnType): FilterOp[] {
  const numericCmp: FilterOp[] = ['eq', 'ne', 'lt', 'le', 'gt', 'ge', 'between', 'in', 'notIn', 'isNull', 'isNotNull'];
  const stringCmp: FilterOp[] = [
    'eq',
    'ne',
    'contains',
    'notContains',
    'startsWith',
    'endsWith',
    'regex',
    'notRegex',
    'in',
    'notIn',
    'isNull',
    'isNotNull',
  ];
  const boolCmp: FilterOp[] = ['eq', 'ne', 'isNull', 'isNotNull'];
  const dateCmp: FilterOp[] = ['eq', 'ne', 'lt', 'le', 'gt', 'ge', 'between', 'isNull', 'isNotNull'];
  switch (t) {
    case 'integer':
    case 'double':
      return numericCmp;
    case 'boolean':
      return boolCmp;
    case 'date':
    case 'datetime':
    case 'time':
      return dateCmp;
    default:
      return stringCmp;
  }
}
