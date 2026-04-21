import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import type { ColumnSchema } from '@/engine/types';
import { conditionToLabel, conditionToSQL } from '@/lib/filter/compile';
import { OP_LABELS, opsForType, type FilterCondition, type FilterOp } from '@/lib/filter/types';
import { TypeIcon } from '@/components/shared/TypeIcon';

interface BuildValue {
  expr: string;
  label: string;
  condition?: FilterCondition;
}

interface Props {
  schema: ColumnSchema[];
  initial?: { expr: string; label?: string; condition?: FilterCondition };
  onApply: (v: BuildValue) => void;
  onCancel: () => void;
}

export function FilterBuilder({ schema, initial, onApply, onCancel }: Props) {
  const [mode, setMode] = useState<'structured' | 'raw'>(initial?.condition ? 'structured' : initial?.expr ? 'raw' : 'structured');
  const [columnName, setColumnName] = useState<string>(initial?.condition?.column ?? schema[0]?.name ?? '');
  const column = useMemo(() => schema.find((c) => c.name === columnName), [schema, columnName]);
  const [op, setOp] = useState<FilterOp>(initial?.condition?.op ?? 'eq');
  const availableOps = useMemo(() => opsForType(column?.type), [column]);
  const [value, setValue] = useState(initial?.condition?.value ?? '');
  const [valuesText, setValuesText] = useState((initial?.condition?.values ?? []).join(', '));
  const [lo, setLo] = useState(initial?.condition?.lo ?? '');
  const [hi, setHi] = useState(initial?.condition?.hi ?? '');
  const [caseInsensitive, setCaseInsensitive] = useState(initial?.condition?.caseInsensitive ?? false);
  const [negate, setNegate] = useState(initial?.condition?.negate ?? false);
  const [rawExpr, setRawExpr] = useState(initial?.expr ?? '');
  const [columnSearch, setColumnSearch] = useState('');

  useEffect(() => {
    if (!availableOps.includes(op)) setOp(availableOps[0] ?? 'eq');
  }, [availableOps, op]);

  const filteredColumns = useMemo(() => {
    const q = columnSearch.trim().toLowerCase();
    if (!q) return schema;
    return schema.filter((c) => c.name.toLowerCase().includes(q));
  }, [schema, columnSearch]);

  const condition: FilterCondition | null =
    mode === 'structured' && column
      ? {
          column: column.name,
          columnType: column.type,
          op,
          value: value || undefined,
          values: ['in', 'notIn'].includes(op)
            ? valuesText.split(/[\n,]/).map((s) => s.trim()).filter(Boolean)
            : undefined,
          lo: op === 'between' ? lo : undefined,
          hi: op === 'between' ? hi : undefined,
          caseInsensitive,
          negate,
        }
      : null;

  const preview =
    mode === 'structured' && condition
      ? conditionToSQL(condition)
      : rawExpr;

  const needsValue = !['isNull', 'isNotNull', 'in', 'notIn', 'between'].includes(op);
  const canApply = mode === 'raw' ? rawExpr.trim().length > 0 : !!column && (!needsValue || value.length > 0 || ['in', 'notIn', 'between'].includes(op));

  function apply() {
    if (mode === 'raw') {
      onApply({ expr: rawExpr.trim(), label: rawExpr.trim().slice(0, 40) });
      return;
    }
    if (!condition) return;
    onApply({ expr: conditionToSQL(condition), label: conditionToLabel(condition), condition });
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <div className="flex gap-1">
          <button
            className={`rounded px-2 py-0.5 text-xs ${mode === 'structured' ? 'bg-accent' : 'hover:bg-accent/50'}`}
            onClick={() => setMode('structured')}
          >
            Builder
          </button>
          <button
            className={`rounded px-2 py-0.5 text-xs ${mode === 'raw' ? 'bg-accent' : 'hover:bg-accent/50'}`}
            onClick={() => setMode('raw')}
          >
            SQL
          </button>
        </div>
      </div>

      {mode === 'structured' ? (
        <>
          <div>
            <Label>Column</Label>
            <div className="mt-1 space-y-1">
              <Input
                placeholder="Search columns…"
                value={columnSearch}
                onChange={(e) => setColumnSearch(e.target.value)}
                className="h-7"
              />
              <div className="max-h-32 overflow-auto rounded-md border scrollbar-thin">
                {filteredColumns.map((c) => (
                  <button
                    key={c.name}
                    onClick={() => setColumnName(c.name)}
                    className={`flex w-full items-center gap-1.5 px-2 py-1 text-left text-xs hover:bg-accent ${
                      columnName === c.name ? 'bg-accent' : ''
                    }`}
                  >
                    <TypeIcon type={c.type} />
                    <span className="truncate">{c.name}</span>
                    <span className="ml-auto text-[0.6rem] uppercase opacity-60">{c.type}</span>
                  </button>
                ))}
                {filteredColumns.length === 0 && (
                  <div className="px-2 py-1 text-xs text-muted-foreground">No matches</div>
                )}
              </div>
            </div>
          </div>

          <div>
            <Label>Operator</Label>
            <Select value={op} onValueChange={(v) => setOp(v as FilterOp)}>
              <SelectTrigger className="h-8">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {availableOps.map((o) => (
                  <SelectItem key={o} value={o}>
                    {OP_LABELS[o]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {op === 'between' ? (
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label>From</Label>
                <Input value={lo} onChange={(e) => setLo(e.target.value)} />
              </div>
              <div>
                <Label>To</Label>
                <Input value={hi} onChange={(e) => setHi(e.target.value)} />
              </div>
            </div>
          ) : op === 'in' || op === 'notIn' ? (
            <div>
              <Label>Values (comma or newline separated)</Label>
              <Textarea rows={3} value={valuesText} onChange={(e) => setValuesText(e.target.value)} />
            </div>
          ) : op === 'isNull' || op === 'isNotNull' ? null : (
            <div>
              <Label>{op === 'regex' || op === 'notRegex' ? 'Regex pattern' : 'Value'}</Label>
              <Input
                value={value}
                onChange={(e) => setValue(e.target.value)}
                placeholder={op === 'regex' || op === 'notRegex' ? '^foo.*bar$' : ''}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && canApply) {
                    e.preventDefault();
                    apply();
                  }
                }}
              />
            </div>
          )}

          {column && (column.type === 'string' || column.type === 'categorical') && op !== 'isNull' && op !== 'isNotNull' && (
            <div className="flex items-center justify-between rounded-md border px-2 py-1 text-xs">
              <span>Case insensitive</span>
              <Switch checked={caseInsensitive} onCheckedChange={setCaseInsensitive} />
            </div>
          )}
          <div className="flex items-center justify-between rounded-md border px-2 py-1 text-xs">
            <span>Negate (NOT)</span>
            <Switch checked={negate} onCheckedChange={setNegate} />
          </div>
        </>
      ) : (
        <div>
          <Label>SQL WHERE fragment</Label>
          <Textarea
            rows={3}
            value={rawExpr}
            onChange={(e) => setRawExpr(e.target.value)}
            placeholder={`"price" > 10 AND regexp_matches("sku", '^AB')`}
          />
        </div>
      )}

      <div className="rounded-md border bg-muted/40 px-2 py-1">
        <div className="text-[0.65rem] uppercase tracking-wide text-muted-foreground">Preview SQL</div>
        <div className="break-words font-mono text-[0.7rem]">{preview || <span className="opacity-50">—</span>}</div>
      </div>

      <div className="flex justify-end gap-2">
        <Button variant="outline" size="sm" onClick={onCancel}>
          Cancel
        </Button>
        <Button size="sm" disabled={!canApply} onClick={apply}>
          {initial ? 'Save' : 'Add filter'}
        </Button>
      </div>
    </div>
  );
}
