export type ColumnType =
  | 'integer'
  | 'double'
  | 'boolean'
  | 'string'
  | 'categorical'
  | 'date'
  | 'datetime'
  | 'time';

export interface ColumnSchema {
  name: string;
  type: ColumnType;
  levels?: string[];
  nullable: boolean;
}

export type DatasetId = string;

export interface Dataset {
  id: DatasetId;
  name: string;
  source: { kind: 'file'; filename: string } | { kind: 'derived' };
  rawSchema: ColumnSchema[];
  currentSchema: ColumnSchema[];
  rowCount: number;
}

export interface ImportOpts {
  delimiter?: string;
  header?: boolean;
  quote?: string;
  encoding?: string;
  nullStrings?: string[];
  sampleSize?: number;
  sheet?: string | number;
  format?: 'csv' | 'tsv' | 'parquet' | 'json' | 'ndjson' | 'xlsx' | 'arrow' | 'auto';
}

export interface Summary {
  rowCount: number;
  columns: ColumnSummary[];
}

export interface ColumnSummary {
  name: string;
  type: ColumnType;
  nullCount: number;
  distinctCount?: number;
  min?: number | string | null;
  max?: number | string | null;
  mean?: number | null;
  median?: number | null;
  stddev?: number | null;
  q1?: number | null;
  q3?: number | null;
  topValues?: { value: string; count: number }[];
}

export interface DistOpts {
  bins?: number;
  kind?: 'histogram' | 'density' | 'ecdf' | 'qq';
  sampleLimit?: number;
}

export interface DistResult {
  column: string;
  kind: NonNullable<DistOpts['kind']>;
  bins?: { x0: number; x1: number; count: number }[];
  density?: { x: number; y: number }[];
  ecdf?: { x: number; p: number }[];
  qq?: { theoretical: number; sample: number }[];
  summary: ColumnSummary;
}

export interface MissingReport {
  rowCount: number;
  columns: { name: string; nullCount: number; nullRate: number }[];
  matrix?: { sampleSize: number; data: Uint8Array; columns: string[] };
  coOccurrence?: { columns: string[]; phi: number[][] };
  upset?: { pattern: string; count: number }[];
}

export type ExportFormat = 'csv' | 'tsv' | 'parquet' | 'xlsx' | 'json' | 'ndjson' | 'arrow';

export type ArrowIPC = Uint8Array;
