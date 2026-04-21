import { useEffect, useState } from 'react';
import { getEngine } from '@/engine/client';
import type { DistResult } from '@/engine/types';
import { histogram } from '@/lib/plots/histogram';
import { usePlot } from '@/lib/plots/usePlot';

export function HistogramPreview({ datasetId, column }: { datasetId: string; column: string }) {
  const [dist, setDist] = useState<DistResult | null>(null);
  useEffect(() => {
    if (!datasetId || !column) return;
    let cancelled = false;
    getEngine()
      .distribution(datasetId, column, { kind: 'histogram', bins: 30 })
      .then((d) => !cancelled && setDist(d))
      .catch(() => !cancelled && setDist(null));
    return () => {
      cancelled = true;
    };
  }, [datasetId, column]);

  const ref = usePlot(() => (dist?.bins ? histogram(dist.bins, { width: 280, height: 120 }) : null), [dist]);
  return <div ref={ref} className="text-primary" />;
}
