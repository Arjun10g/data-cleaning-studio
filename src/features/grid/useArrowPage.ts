import { useEffect, useState } from 'react';
import * as arrow from 'apache-arrow';
import { getEngine } from '@/engine/client';
import type { DatasetId } from '@/engine/types';
import { fromIPC } from '@/lib/arrow/helpers';

export function useArrowPage(datasetId: DatasetId | null, offset: number, limit: number) {
  const [table, setTable] = useState<arrow.Table | null>(null);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (!datasetId) {
      setTable(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    getEngine()
      .page(datasetId, offset, limit)
      .then((ipc) => {
        if (!cancelled) setTable(fromIPC(ipc));
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [datasetId, offset, limit]);
  return { table, loading };
}
