import { useMemo, useState } from 'react';
import type { ColumnType } from '@/engine/types';
import { useDatasets } from '@/store/datasets';
import { useSelection } from '@/store/selection';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { TypeIcon } from '@/components/shared/TypeIcon';
import { BulkRenameDialog } from './BulkRenameDialog';
import { PromoteHeaderControl } from './PromoteHeaderControl';

const TYPES: ColumnType[] = ['integer', 'double', 'boolean', 'string', 'categorical', 'date', 'datetime', 'time'];

export function SchemaEditor() {
  const { datasets, applyStep } = useDatasets();
  const { activeDataset, activeColumn, setActiveColumn } = useSelection();
  const dataset = datasets.find((d) => d.id === activeDataset);
  const schema = dataset?.currentSchema ?? [];
  const selected = useMemo(() => schema.find((c) => c.name === activeColumn) ?? schema[0], [schema, activeColumn]);
  const [format, setFormat] = useState('%Y-%m-%d');

  if (!dataset) return <p className="text-xs text-muted-foreground">No active dataset.</p>;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <Label>Columns</Label>
        <BulkRenameDialog />
      </div>
      <PromoteHeaderControl />
      <ul className="max-h-56 overflow-auto rounded-md border scrollbar-thin">
        {schema.map((c) => (
          <li key={c.name}>
            <button
              onClick={() => setActiveColumn(c.name)}
              className={`flex w-full items-center gap-1.5 border-b px-2 py-1 text-left text-xs hover:bg-accent ${
                selected?.name === c.name ? 'bg-accent' : ''
              }`}
            >
              <TypeIcon type={c.type} />
              <span className="truncate">{c.name}</span>
              <span className="ml-auto text-[0.625rem] uppercase opacity-60">{c.type}</span>
            </button>
          </li>
        ))}
      </ul>
      {selected && (
        <div className="space-y-2 rounded-md border p-2">
          <div className="text-xs font-semibold">{selected.name}</div>
          <div className="flex items-center gap-2">
            <Label className="w-10">Type</Label>
            <Select
              value={selected.type}
              onValueChange={async (v) => {
                await applyStep({
                  kind: 'retype',
                  datasetId: dataset.id,
                  column: selected.name,
                  to: v as ColumnType,
                  format: v === 'date' || v === 'datetime' || v === 'time' ? format : undefined,
                });
              }}
            >
              <SelectTrigger className="h-8">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TYPES.map((t) => (
                  <SelectItem key={t} value={t}>
                    {t}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {(selected.type === 'date' || selected.type === 'datetime' || selected.type === 'time') && (
            <div className="flex items-center gap-2">
              <Label className="w-10">Fmt</Label>
              <Input value={format} onChange={(e) => setFormat(e.target.value)} placeholder="%Y-%m-%d" />
            </div>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() => applyStep({ kind: 'drop', datasetId: dataset.id, columns: [selected.name] })}
            className="w-full"
          >
            Drop column
          </Button>
        </div>
      )}
    </div>
  );
}
