import { useEffect, useState } from 'react';
import { ArrowUpFromLine } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useDatasets } from '@/store/datasets';
import { useSelection } from '@/store/selection';
import { getEngine } from '@/engine/client';

export function PromoteHeaderControl() {
  const { promoteHeader, datasets } = useDatasets();
  const { activeDataset } = useSelection();
  const [rowNum, setRowNum] = useState(1);
  const [preview, setPreview] = useState<{ column: string; value: string | null }[] | null>(null);
  const [loading, setLoading] = useState(false);

  const ds = datasets.find((d) => d.id === activeDataset);
  const rowMax = ds?.rowCount ?? 0;
  const disabled = !activeDataset || rowNum < 1 || rowNum > rowMax;

  useEffect(() => {
    if (!activeDataset || rowNum < 1 || rowNum > rowMax) {
      setPreview(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const t = setTimeout(() => {
      getEngine()
        .previewRow(activeDataset, rowNum - 1)
        .then((p) => !cancelled && setPreview(p))
        .catch(() => !cancelled && setPreview(null))
        .finally(() => !cancelled && setLoading(false));
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [activeDataset, rowNum, rowMax]);

  const nonNull = preview?.filter((p) => p.value && p.value.trim() !== '') ?? [];

  return (
    <div className="space-y-2 rounded-md border p-2">
      <div className="flex items-end gap-2">
        <div className="flex-1">
          <div className="mb-0.5 text-[0.65rem] uppercase tracking-wide text-muted-foreground">
            Promote row → headers
          </div>
          <Input
            type="number"
            min={1}
            max={rowMax || undefined}
            value={rowNum}
            onChange={(e) => setRowNum(Math.max(1, parseInt(e.target.value) || 1))}
            placeholder="Row number (1-based)"
            className="h-7 text-xs"
          />
        </div>
        <Button
          size="sm"
          variant="outline"
          disabled={disabled}
          onClick={() => activeDataset && void promoteHeader(activeDataset, rowNum - 1)}
          title="Use this row's values as column names and drop all rows up to and including it"
        >
          <ArrowUpFromLine className="h-3 w-3" />
          Promote
        </Button>
      </div>
      <div className="max-h-28 overflow-auto rounded border bg-muted/30 p-1 scrollbar-thin">
        {loading ? (
          <p className="px-1 text-[0.65rem] text-muted-foreground">Loading…</p>
        ) : !preview ? (
          <p className="px-1 text-[0.65rem] text-muted-foreground">
            Enter a row number to preview.
          </p>
        ) : nonNull.length === 0 ? (
          <p className="px-1 text-[0.65rem] text-destructive">
            Row {rowNum} is entirely empty — promoting it won't rename any columns.
          </p>
        ) : (
          <>
            <div className="px-1 pb-1 text-[0.65rem] text-muted-foreground">
              Row {rowNum} preview ({nonNull.length}/{preview.length} non-empty)
            </div>
            <ul className="space-y-0.5 px-1 font-mono text-[0.65rem]">
              {nonNull.slice(0, 8).map((p) => (
                <li key={p.column} className="flex gap-1 truncate">
                  <span className="shrink-0 text-muted-foreground">{p.column}:</span>
                  <span className="truncate">{p.value}</span>
                </li>
              ))}
              {nonNull.length > 8 && (
                <li className="text-muted-foreground">…+{nonNull.length - 8} more</li>
              )}
            </ul>
          </>
        )}
      </div>
      <p className="text-[0.65rem] text-muted-foreground">
        Also drops rows 1–{rowNum}.
      </p>
    </div>
  );
}
