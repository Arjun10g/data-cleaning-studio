import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { useDatasets } from '@/store/datasets';
import { useSelection } from '@/store/selection';
import type { TransformOp } from '@/engine/recipe/types';
import { HistogramPreview } from '@/features/distributions/HistogramPreview';

const OPS: { op: TransformOp; label: string; params?: 'winsor' | 'boxcox' | 'round' }[] = [
  { op: 'log', label: 'log' },
  { op: 'log1p', label: 'log1p' },
  { op: 'log10', label: 'log10' },
  { op: 'sqrt', label: 'sqrt' },
  { op: 'square', label: 'square' },
  { op: 'reciprocal', label: 'reciprocal' },
  { op: 'zscore', label: 'z-score' },
  { op: 'minmax', label: 'min-max' },
  { op: 'robust', label: 'robust (median/IQR)' },
  { op: 'winsorize', label: 'winsorize', params: 'winsor' },
  { op: 'boxcox', label: 'box-cox (λ)', params: 'boxcox' },
  { op: 'yeojohnson', label: 'yeo-johnson (λ)', params: 'boxcox' },
  { op: 'rankINT', label: 'rank INT (normal)' },
  { op: 'abs', label: 'abs' },
  { op: 'sign', label: 'sign' },
  { op: 'round', label: 'round', params: 'round' },
];

export function TransformPanel() {
  const { datasets, applyStep } = useDatasets();
  const { activeDataset, activeColumn, setActiveColumn } = useSelection();
  const ds = datasets.find((d) => d.id === activeDataset);
  const numericCols = useMemo(
    () => (ds?.currentSchema ?? []).filter((c) => c.type === 'integer' || c.type === 'double').map((c) => c.name),
    [ds],
  );
  const [col, setCol] = useState(activeColumn ?? numericCols[0] ?? '');
  const [op, setOp] = useState<TransformOp>('log');
  const [overwrite, setOverwrite] = useState(false);
  const [pLow, setPLow] = useState(0.01);
  const [pHigh, setPHigh] = useState(0.99);
  const [lambda, setLambda] = useState(0);
  const [digits, setDigits] = useState(2);

  if (!ds) return <p className="text-xs text-muted-foreground">No active dataset.</p>;
  if (numericCols.length === 0) return <p className="text-xs text-muted-foreground">No numeric columns.</p>;

  const paramsKind = OPS.find((o) => o.op === op)?.params;
  const params: Record<string, unknown> = {};
  if (paramsKind === 'winsor') {
    params.pLow = pLow;
    params.pHigh = pHigh;
  } else if (paramsKind === 'boxcox') {
    params.lambda = lambda;
  } else if (paramsKind === 'round') {
    params.digits = digits;
  }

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
      <Label>Operation</Label>
      <Select value={op} onValueChange={(v) => setOp(v as TransformOp)}>
        <SelectTrigger>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {OPS.map((o) => (
            <SelectItem key={o.op} value={o.op}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {paramsKind === 'winsor' && (
        <div className="grid grid-cols-2 gap-1">
          <div>
            <Label>p-low</Label>
            <Input type="number" step="0.01" value={pLow} onChange={(e) => setPLow(parseFloat(e.target.value))} />
          </div>
          <div>
            <Label>p-high</Label>
            <Input type="number" step="0.01" value={pHigh} onChange={(e) => setPHigh(parseFloat(e.target.value))} />
          </div>
        </div>
      )}
      {paramsKind === 'boxcox' && (
        <div>
          <Label>λ</Label>
          <Input type="number" step="0.1" value={lambda} onChange={(e) => setLambda(parseFloat(e.target.value))} />
        </div>
      )}
      {paramsKind === 'round' && (
        <div>
          <Label>Digits</Label>
          <Input type="number" value={digits} onChange={(e) => setDigits(parseInt(e.target.value))} />
        </div>
      )}
      <div className="flex items-center justify-between rounded-md border px-2 py-1">
        <span className="text-xs">Overwrite column</span>
        <Switch checked={overwrite} onCheckedChange={setOverwrite} />
      </div>
      <HistogramPreview datasetId={ds.id} column={col} />
      <Button
        size="sm"
        className="w-full"
        disabled={!col}
        onClick={() =>
          applyStep({
            kind: 'transform',
            datasetId: ds.id,
            column: col,
            op,
            target: overwrite ? 'overwrite' : 'new',
            params,
          })
        }
      >
        Apply
      </Button>
    </div>
  );
}
