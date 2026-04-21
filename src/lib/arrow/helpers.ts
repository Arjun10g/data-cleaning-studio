import * as arrow from 'apache-arrow';
import type { ArrowIPC } from '@/engine/types';

export function fromIPC(ipc: ArrowIPC): arrow.Table {
  return arrow.tableFromIPC(ipc);
}

export function columnToNumberArray(t: arrow.Table, name: string): number[] {
  const v = t.getChild(name);
  if (!v) return [];
  const out: number[] = [];
  for (let i = 0; i < t.numRows; i++) {
    const x = v.get(i);
    if (x == null) continue;
    const n = Number(x);
    if (Number.isFinite(n)) out.push(n);
  }
  return out;
}

export function columnToStringArray(t: arrow.Table, name: string): (string | null)[] {
  const v = t.getChild(name);
  if (!v) return [];
  const out: (string | null)[] = [];
  for (let i = 0; i < t.numRows; i++) {
    const x = v.get(i);
    out.push(x == null ? null : String(x));
  }
  return out;
}

export function rowToObject(t: arrow.Table, i: number): Record<string, unknown> {
  const obj: Record<string, unknown> = {};
  for (const f of t.schema.fields) {
    obj[f.name] = t.getChild(f.name)?.get(i) ?? null;
  }
  return obj;
}
