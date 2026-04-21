import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useDatasets } from '@/store/datasets';
import { useSelection } from '@/store/selection';
import { getEngine } from '@/engine/client';
import { fromIPC } from '@/lib/arrow/helpers';

export function DuplicatesPanel() {
  const { datasets, applyStep } = useDatasets();
  const { activeDataset } = useSelection();
  const ds = datasets.find((d) => d.id === activeDataset);
  const cols = ds?.currentSchema ?? [];
  const [selected, setSelected] = useState<string[]>([]);
  const [keep, setKeep] = useState<'first' | 'last'>('first');
  const [dupes, setDupes] = useState<number | null>(null);

  useEffect(() => {
    setSelected([]);
    setDupes(null);
  }, [activeDataset]);

  const sql = useMemo(() => {
    if (!selected.length) return null;
    const keys = selected.map((c) => `"${c}"`).join(', ');
    return `SELECT count(*) - count(DISTINCT (${keys})) AS dupes FROM CURRENT`;
  }, [selected]);

  if (!ds) return <p className="text-xs text-muted-foreground">No active dataset.</p>;

  async function scan() {
    if (!ds || !sql) return;
    const ipc = await getEngine().query(ds.id, sql);
    const t = fromIPC(ipc);
    setDupes(Number(t.getChild('dupes')?.get(0) ?? 0));
  }

  return (
    <div className="space-y-2">
      <Label>Key columns</Label>
      <div className="flex flex-wrap gap-1">
        {cols.map((c) => (
          <button
            key={c.name}
            onClick={() =>
              setSelected((s) => (s.includes(c.name) ? s.filter((x) => x !== c.name) : [...s, c.name]))
            }
            className={`rounded-md border px-2 py-0.5 text-xs ${
              selected.includes(c.name) ? 'bg-primary text-primary-foreground' : 'bg-background'
            }`}
          >
            {c.name}
          </button>
        ))}
      </div>
      <div className="flex items-center gap-2">
        <Button variant="outline" size="sm" onClick={scan} disabled={!selected.length}>
          Scan
        </Button>
        {dupes !== null && (
          <span className="text-xs">
            <span className="font-mono font-semibold">{dupes.toLocaleString()}</span> duplicate rows
          </span>
        )}
      </div>
      <Label>Keep</Label>
      <Select value={keep} onValueChange={(v) => setKeep(v as typeof keep)}>
        <SelectTrigger>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="first">first</SelectItem>
          <SelectItem value="last">last</SelectItem>
        </SelectContent>
      </Select>
      <Button
        size="sm"
        className="w-full"
        disabled={!selected.length}
        onClick={() =>
          applyStep({
            kind: 'dropDuplicates',
            datasetId: ds.id,
            keys: selected,
            keep,
          })
        }
      >
        Drop duplicates
      </Button>
    </div>
  );
}
