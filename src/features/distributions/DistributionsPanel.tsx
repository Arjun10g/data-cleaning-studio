import { useEffect, useMemo, useState } from 'react';
import { useDatasets } from '@/store/datasets';
import { useSelection } from '@/store/selection';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { StatPill } from '@/components/shared/StatPill';
import { getEngine } from '@/engine/client';
import { histogram } from '@/lib/plots/histogram';
import { density } from '@/lib/plots/density';
import { ecdf as ecdfPlot } from '@/lib/plots/ecdf';
import { qq as qqPlot } from '@/lib/plots/qq';
import { box as boxPlot } from '@/lib/plots/box';
import { violin as violinPlot } from '@/lib/plots/violin';
import { beeswarm } from '@/lib/plots/beeswarm';
import { bar as barPlot } from '@/lib/plots/bar';
import { usePlot } from '@/lib/plots/usePlot';
import { fromIPC, columnToNumberArray } from '@/lib/arrow/helpers';
import type { DistResult, ColumnSummary } from '@/engine/types';

export function DistributionsPanel() {
  const { datasets } = useDatasets();
  const { activeDataset, activeColumn, setActiveColumn } = useSelection();
  const ds = datasets.find((d) => d.id === activeDataset);
  const cols = ds?.currentSchema ?? [];
  const numericCols = useMemo(() => cols.filter((c) => c.type === 'integer' || c.type === 'double'), [cols]);
  const categoricalCols = useMemo(() => cols.filter((c) => c.type === 'string' || c.type === 'categorical' || c.type === 'boolean'), [cols]);
  const col = activeColumn ?? numericCols[0]?.name ?? categoricalCols[0]?.name ?? null;
  const colType = cols.find((c) => c.name === col)?.type;

  const [sample, setSample] = useState<number[]>([]);
  const [dist, setDist] = useState<DistResult | null>(null);
  const [ecdf, setEcdf] = useState<DistResult | null>(null);
  const [qq, setQq] = useState<DistResult | null>(null);
  const [summary, setSummary] = useState<ColumnSummary | null>(null);

  useEffect(() => {
    if (!ds || !col) return;
    let cancelled = false;
    (async () => {
      const e = getEngine();
      if (colType === 'integer' || colType === 'double') {
        const [h, ec, q, sRow, ipc] = await Promise.all([
          e.distribution(ds.id, col, { kind: 'histogram', bins: 40 }),
          e.distribution(ds.id, col, { kind: 'ecdf', sampleLimit: 100_000 }),
          e.distribution(ds.id, col, { kind: 'qq', sampleLimit: 3000 }),
          e.summary(ds.id, col),
          e.query(ds.id, `SELECT "${col}" AS v FROM CURRENT WHERE "${col}" IS NOT NULL USING SAMPLE 5000 ROWS`),
        ]);
        if (cancelled) return;
        setDist(h);
        setEcdf(ec);
        setQq(q);
        setSummary(sRow.columns[0] ?? null);
        const tbl = fromIPC(ipc);
        setSample(columnToNumberArray(tbl, 'v'));
      } else {
        const s = await e.summary(ds.id, col);
        if (cancelled) return;
        setDist(null);
        setEcdf(null);
        setQq(null);
        setSummary(s.columns[0] ?? null);
        setSample([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [ds, col, colType]);

  const histRef = usePlot(() => (dist?.bins ? histogram(dist.bins) : null), [dist]);
  const densRef = usePlot(() => (sample.length ? density(kde(sample, 60)) : null), [sample]);
  const ecdfRef = usePlot(() => (ecdf?.ecdf ? ecdfPlot(ecdf.ecdf) : null), [ecdf]);
  const qqRef = usePlot(() => (qq?.qq ? qqPlot(qq.qq) : null), [qq]);
  const boxRef = usePlot(() => (sample.length ? boxPlot(sample) : null), [sample]);
  const violinRef = usePlot(() => (sample.length ? violinPlot(sample) : null), [sample]);
  const swarmRef = usePlot(() => (sample.length ? beeswarm(sample.slice(0, 800)) : null), [sample]);
  const catRef = usePlot(
    () => (summary?.topValues?.length ? barPlot(summary.topValues.map((v) => ({ value: v.value, count: v.count }))) : null),
    [summary],
  );

  if (!ds) return <p className="p-4 text-xs text-muted-foreground">No active dataset.</p>;

  return (
    <div className="flex flex-col gap-3 p-3">
      <div className="flex items-center gap-2">
        <Label>Column</Label>
        <Select value={col ?? ''} onValueChange={setActiveColumn}>
          <SelectTrigger className="w-60">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {cols.map((c) => (
              <SelectItem key={c.name} value={c.name}>
                {c.name} <span className="ml-2 opacity-60">({c.type})</span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {summary && (
          <div className="ml-3 flex flex-wrap gap-1">
            <StatPill label="null" value={summary.nullCount} tone={summary.nullCount ? 'warn' : 'ok'} />
            {summary.distinctCount !== undefined && <StatPill label="distinct" value={summary.distinctCount} />}
            {summary.mean != null && <StatPill label="mean" value={fmt(summary.mean)} />}
            {summary.median != null && <StatPill label="median" value={fmt(summary.median)} />}
            {summary.stddev != null && <StatPill label="sd" value={fmt(summary.stddev)} />}
            {summary.min != null && <StatPill label="min" value={fmt(summary.min)} />}
            {summary.max != null && <StatPill label="max" value={fmt(summary.max)} />}
          </div>
        )}
      </div>
      {colType === 'integer' || colType === 'double' ? (
        <div className="grid grid-cols-2 gap-3">
          <PlotCard title="Histogram" hostRef={histRef} />
          <PlotCard title="Density (KDE)" hostRef={densRef} />
          <PlotCard title="ECDF" hostRef={ecdfRef} />
          <PlotCard title="QQ vs Normal" hostRef={qqRef} />
          <PlotCard title="Box" hostRef={boxRef} />
          <PlotCard title="Violin" hostRef={violinRef} />
          <PlotCard title="Beeswarm (sample)" hostRef={swarmRef} />
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <PlotCard title="Top values" hostRef={catRef} />
        </div>
      )}
    </div>
  );
}

function PlotCard({ title, hostRef }: { title: string; hostRef: React.MutableRefObject<HTMLDivElement | null> }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <div ref={hostRef} className="text-primary" />
      </CardContent>
    </Card>
  );
}

function fmt(v: string | number | null | undefined): string {
  if (v == null) return '-';
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : v.toPrecision(4);
  return String(v);
}

function kde(xs: number[], bins: number): { x: number; y: number }[] {
  if (!xs.length) return [];
  const sorted = [...xs].sort((a, b) => a - b);
  const n = sorted.length;
  const sd = Math.sqrt(xs.reduce((a, b) => a + b * b, 0) / n - Math.pow(xs.reduce((a, b) => a + b, 0) / n, 2));
  const h = 1.06 * (sd || 1) * Math.pow(n, -1 / 5) || 1;
  const lo = sorted[0]!;
  const hi = sorted[n - 1]!;
  const step = (hi - lo) / Math.max(1, bins);
  const out: { x: number; y: number }[] = [];
  for (let i = 0; i <= bins; i++) {
    const x = lo + i * step;
    let sum = 0;
    for (const v of xs) {
      const u = (x - v) / h;
      sum += Math.exp(-0.5 * u * u);
    }
    out.push({ x, y: sum / (n * h * Math.sqrt(2 * Math.PI)) });
  }
  return out;
}
