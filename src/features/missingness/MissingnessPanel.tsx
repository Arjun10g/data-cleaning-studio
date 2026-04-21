import { useEffect, useState } from 'react';
import { useDatasets } from '@/store/datasets';
import { useSelection } from '@/store/selection';
import { getEngine } from '@/engine/client';
import type { MissingReport } from '@/engine/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { MissingSparkline } from '@/components/shared/MissingSparkline';
import { heatmap } from '@/lib/plots/heatmap';
import { upset } from '@/lib/plots/upset';
import { usePlot } from '@/lib/plots/usePlot';
import type { ImputeStrategy } from '@/engine/recipe/types';

export function MissingnessPanel() {
  const { datasets, applyStep } = useDatasets();
  const { activeDataset } = useSelection();
  const ds = datasets.find((d) => d.id === activeDataset);
  const [report, setReport] = useState<MissingReport | null>(null);

  useEffect(() => {
    if (!ds) return;
    let cancelled = false;
    getEngine()
      .missingness(ds.id)
      .then((r) => !cancelled && setReport(r))
      .catch(() => !cancelled && setReport(null));
    return () => {
      cancelled = true;
    };
  }, [ds]);

  const heatmapRef = usePlot(() => {
    if (!report?.coOccurrence) return null;
    const cols = report.coOccurrence.columns;
    const data: { x: string; y: string; v: number }[] = [];
    cols.forEach((r, i) =>
      cols.forEach((c, j) => {
        data.push({ x: c, y: r, v: report.coOccurrence!.phi[i]![j] ?? 0 });
      }),
    );
    return heatmap(data, { width: 360, height: 320, xDomain: cols, yDomain: cols });
  }, [report]);

  const upsetRef = usePlot(() => {
    const cols = report?.coOccurrence?.columns ?? [];
    if (!report?.upset || !cols.length) return null;
    return upset(report.upset, cols, { width: 520 });
  }, [report]);

  if (!ds) return <p className="p-4 text-xs text-muted-foreground">No active dataset.</p>;
  if (!report) return <p className="p-4 text-xs text-muted-foreground">Computing…</p>;

  return (
    <div className="flex flex-col gap-3 p-3">
      <Card>
        <CardHeader>
          <CardTitle>Per-column missingness</CardTitle>
        </CardHeader>
        <CardContent>
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-muted-foreground">
                <th className="py-1">Column</th>
                <th className="py-1 text-right">Null</th>
                <th className="py-1 text-right">%</th>
                <th className="py-1">Bar</th>
                <th className="py-1 text-right">Impute</th>
              </tr>
            </thead>
            <tbody>
              {report.columns.map((c) => (
                <tr key={c.name} className="border-t">
                  <td className="py-1 font-mono">{c.name}</td>
                  <td className="py-1 text-right">{c.nullCount.toLocaleString()}</td>
                  <td className="py-1 text-right">{(c.nullRate * 100).toFixed(1)}</td>
                  <td className="py-1">
                    <MissingSparkline rate={c.nullRate} width={120} />
                  </td>
                  <td className="py-1 text-right">
                    <ImputeMenu
                      onPick={(strategy) =>
                        applyStep({ kind: 'impute', datasetId: ds.id, column: c.name, strategy })
                      }
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
      <div className="grid grid-cols-2 gap-3">
        <Card>
          <CardHeader>
            <CardTitle>
              Missingness co-occurrence (φ)
              {report.coOccurrence && report.coOccurrence.columns.length < report.columns.length && (
                <span className="ml-1 text-[0.65rem] font-normal text-muted-foreground">
                  top {report.coOccurrence.columns.length} by null rate
                </span>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div ref={heatmapRef} className="text-primary" />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>UpSet — top missing patterns</CardTitle>
          </CardHeader>
          <CardContent>
            <div ref={upsetRef} className="text-primary overflow-auto" />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function ImputeMenu({ onPick }: { onPick: (s: ImputeStrategy) => void }) {
  const [val, setVal] = useState<ImputeStrategy | ''>('');
  const opts: ImputeStrategy[] = ['dropRow', 'mean', 'median', 'mode', 'ffill', 'bfill', 'constant'];
  return (
    <div className="flex items-center gap-1">
      <Select value={val} onValueChange={(v) => setVal(v as ImputeStrategy)}>
        <SelectTrigger className="h-7 w-28 text-xs">
          <SelectValue placeholder="strategy" />
        </SelectTrigger>
        <SelectContent>
          {opts.map((o) => (
            <SelectItem key={o} value={o}>
              {o}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button
        size="sm"
        variant="outline"
        className="h-7 px-2 text-xs"
        disabled={!val}
        onClick={() => val && onPick(val)}
      >
        Apply
      </Button>
    </div>
  );
}

void Label;
