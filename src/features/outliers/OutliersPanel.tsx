import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useDatasets } from '@/store/datasets';
import { useSelection } from '@/store/selection';

export function OutliersPanel() {
  const { datasets, applyStep } = useDatasets();
  const { activeDataset, activeColumn, setActiveColumn } = useSelection();
  const ds = datasets.find((d) => d.id === activeDataset);
  const numericCols = useMemo(
    () => (ds?.currentSchema ?? []).filter((c) => c.type === 'integer' || c.type === 'double').map((c) => c.name),
    [ds],
  );
  const [col, setCol] = useState(activeColumn ?? numericCols[0] ?? '');
  const [rule, setRule] = useState<'iqr' | 'z' | 'mad'>('iqr');
  const [threshold, setThreshold] = useState(1.5);
  const newColumn = `${col}_outlier`;

  if (!ds) return <p className="text-xs text-muted-foreground">No active dataset.</p>;
  if (!numericCols.length) return <p className="text-xs text-muted-foreground">No numeric columns.</p>;

  return (
    <div className="space-y-2">
      <Label>Column</Label>
      <Select
        value={col}
        onValueChange={(v) => {
          setCol(v);
          setActiveColumn(v);
        }}
      >
        <SelectTrigger>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {numericCols.map((c) => (
            <SelectItem key={c} value={c}>
              {c}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Label>Rule</Label>
      <Select value={rule} onValueChange={(v) => setRule(v as typeof rule)}>
        <SelectTrigger>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="iqr">IQR (Tukey)</SelectItem>
          <SelectItem value="z">z-score</SelectItem>
          <SelectItem value="mad">MAD (robust)</SelectItem>
        </SelectContent>
      </Select>
      <Label>Threshold</Label>
      <Input type="number" step="0.1" value={threshold} onChange={(e) => setThreshold(parseFloat(e.target.value))} />
      <p className="text-xs text-muted-foreground">Adds a boolean column; rows are never dropped.</p>
      <Button
        size="sm"
        className="w-full"
        disabled={!col}
        onClick={() =>
          applyStep({
            kind: 'flagOutliers',
            datasetId: ds.id,
            column: col,
            rule,
            threshold,
            newColumn,
          })
        }
      >
        Flag → {newColumn}
      </Button>
    </div>
  );
}
