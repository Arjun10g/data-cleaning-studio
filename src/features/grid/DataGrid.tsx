import { useEffect, useMemo, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Trash2, X } from 'lucide-react';
import { useSelection } from '@/store/selection';
import { useDatasets } from '@/store/datasets';
import { useArrowPage } from './useArrowPage';
import { TypeIcon } from '@/components/shared/TypeIcon';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils/cn';
import { ColumnHeaderMenu } from './ColumnHeaderMenu';
import { RenameInlineInput } from './RenameInlineInput';
import { RowContextMenu } from './RowContextMenu';
import { PageSizePicker } from './PageSizePicker';

const COL_WIDTH = 140;
const ROW_HEIGHT = 28;
const ROW_NUM_WIDTH = 64;

export function DataGrid() {
  const { activeDataset, activeColumn, setActiveColumn, hiddenColumns, pageSize, setPageSize } =
    useSelection();
  const { datasets, dropRows } = useDatasets();
  const dataset = datasets.find((d) => d.id === activeDataset) ?? null;
  const [page, setPage] = useState(0);
  useEffect(() => setPage(0), [activeDataset, pageSize]);

  const { table, loading } = useArrowPage(activeDataset, page * pageSize, pageSize);
  const fullSchema = dataset?.currentSchema ?? [];
  const hiddenKey = activeDataset ? (hiddenColumns[activeDataset] ?? []).slice().sort().join('|') : '';
  const schema = useMemo(
    () => fullSchema.filter((c) => !(hiddenKey ? new Set(hiddenKey.split('|')) : new Set()).has(c.name)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fullSchema.map((c) => c.name).join('|'), hiddenKey],
  );
  const rowCount = table?.numRows ?? 0;
  const totalPages = dataset ? Math.max(1, Math.ceil(dataset.rowCount / pageSize)) : 1;

  const [selectedGlobalRows, setSelectedGlobalRows] = useState<Set<number>>(new Set());
  useEffect(() => setSelectedGlobalRows(new Set()), [activeDataset]);
  const [anchor, setAnchor] = useState<number | null>(null);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const rowVirt = useVirtualizer({
    count: rowCount,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 8,
  });
  const colVirt = useVirtualizer({
    count: schema.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => COL_WIDTH,
    overscan: 4,
    horizontal: true,
  });

  function toggleRow(globalIndex: number, range = false) {
    setSelectedGlobalRows((prev) => {
      const next = new Set(prev);
      if (range && anchor !== null) {
        const lo = Math.min(anchor, globalIndex);
        const hi = Math.max(anchor, globalIndex);
        for (let i = lo; i <= hi; i++) next.add(i);
      } else if (next.has(globalIndex)) next.delete(globalIndex);
      else next.add(globalIndex);
      return next;
    });
  }

  async function deleteSelected() {
    if (!activeDataset || !selectedGlobalRows.size) return;
    await dropRows(activeDataset, Array.from(selectedGlobalRows).sort((a, b) => a - b));
    setSelectedGlobalRows(new Set());
  }

  const selectedCount = selectedGlobalRows.size;
  const virtualCols = colVirt.getVirtualItems();
  const virtualRows = rowVirt.getVirtualItems();
  const totalWidth = ROW_NUM_WIDTH + colVirt.getTotalSize();

  return (
    <div className="flex flex-1 flex-col">
      <div className="flex items-center justify-between border-b bg-card px-3 py-1 text-xs text-muted-foreground">
        <div>
          {dataset ? (
            <>
              Page {page + 1} / {totalPages} · {dataset.rowCount.toLocaleString()} rows · {schema.length}/{fullSchema.length} cols
              {fullSchema.length - schema.length > 0 && (
                <span className="ml-1 text-muted-foreground/70">({fullSchema.length - schema.length} hidden)</span>
              )}
            </>
          ) : (
            'No dataset'
          )}
        </div>
        <div className="flex items-center gap-2">
          {selectedCount > 0 && (
            <>
              <span className="font-mono">{selectedCount} selected</span>
              <Button
                size="sm"
                variant="destructive"
                className="h-7 px-2 text-xs"
                onClick={deleteSelected}
              >
                <Trash2 className="h-3 w-3" />
                Delete rows
              </Button>
              <button
                className="rounded px-2 py-0.5 hover:bg-accent"
                onClick={() => setSelectedGlobalRows(new Set())}
                title="Clear selection"
              >
                <X className="h-3 w-3" />
              </button>
            </>
          )}
          <PageSizePicker
            value={pageSize}
            max={dataset?.rowCount ?? 0}
            onChange={setPageSize}
          />
          <button
            className="rounded px-2 py-0.5 hover:bg-accent disabled:opacity-40"
            disabled={page === 0}
            onClick={() => setPage((p) => Math.max(0, p - 1))}
          >
            ←
          </button>
          <button
            className="rounded px-2 py-0.5 hover:bg-accent disabled:opacity-40"
            disabled={page >= totalPages - 1}
            onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
          >
            →
          </button>
        </div>
      </div>
      <div className="relative flex-1 overflow-auto scrollbar-thin font-mono text-xs" ref={scrollRef}>
        <div
          style={{
            width: totalWidth,
            height: ROW_HEIGHT + rowVirt.getTotalSize(),
            position: 'relative',
          }}
        >
          {/* Header row */}
          <div
            className="sticky top-0 z-20 bg-card"
            style={{ height: ROW_HEIGHT, width: totalWidth }}
          >
            <div
              className="sticky left-0 top-0 z-30 flex items-center justify-end border-b border-r bg-card px-2 text-muted-foreground"
              style={{ width: ROW_NUM_WIDTH, height: ROW_HEIGHT, position: 'sticky' }}
            >
              #
            </div>
            {virtualCols.map((vc) => {
              const col = schema[vc.index]!;
              return (
                <div
                  key={col.name}
                  className={cn(
                    'group absolute top-0 border-b border-r px-2 py-1 text-left align-middle',
                    activeColumn === col.name && 'bg-accent/40',
                  )}
                  style={{
                    left: ROW_NUM_WIDTH + vc.start,
                    width: COL_WIDTH,
                    height: ROW_HEIGHT,
                  }}
                  onClick={() => setActiveColumn(col.name)}
                >
                  <div className="flex h-full items-center gap-1.5 overflow-hidden">
                    <TypeIcon type={col.type} />
                    <RenameInlineInput name={col.name} />
                    <ColumnHeaderMenu column={col.name} />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Body rows */}
          {virtualRows.map((vr) => {
            const globalIndex = page * pageSize + vr.index;
            const isSelected = selectedGlobalRows.has(globalIndex);
            return (
              <div
                key={vr.index}
                className={cn('group/row absolute left-0', isSelected && 'bg-primary/10')}
                style={{
                  top: ROW_HEIGHT + vr.start,
                  height: ROW_HEIGHT,
                  width: totalWidth,
                }}
              >
                <div
                  className={cn(
                    'sticky left-0 top-0 z-10 flex items-center justify-between gap-1 border-b border-r bg-background px-1 text-muted-foreground',
                    isSelected && 'bg-primary/10',
                  )}
                  style={{ width: ROW_NUM_WIDTH, height: ROW_HEIGHT, position: 'sticky' }}
                >
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={(e) => {
                      const native = e.nativeEvent as MouseEvent;
                      toggleRow(globalIndex, native.shiftKey);
                      if (!native.shiftKey) setAnchor(globalIndex);
                    }}
                    className="h-3 w-3 shrink-0"
                    aria-label={`Select row ${globalIndex + 1}`}
                  />
                  <span className="truncate text-[0.7rem]">{globalIndex + 1}</span>
                  <RowContextMenu
                    globalIndex={globalIndex}
                    onDelete={async () => {
                      if (!activeDataset) return;
                      await dropRows(activeDataset, [globalIndex]);
                    }}
                  />
                </div>
                {virtualCols.map((vc) => {
                  const col = schema[vc.index]!;
                  const val = table?.getChild(col.name)?.get(vr.index);
                  return (
                    <div
                      key={col.name}
                      className={cn(
                        'absolute top-0 truncate border-b border-r px-2 py-1',
                        val == null && 'text-destructive/70',
                        activeColumn === col.name && 'bg-accent/20',
                      )}
                      style={{
                        left: ROW_NUM_WIDTH + vc.start,
                        width: COL_WIDTH,
                        height: ROW_HEIGHT,
                      }}
                    >
                      {val == null ? 'NA' : formatVal(val)}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
        {loading && (
          <div className="pointer-events-none absolute inset-x-0 top-0 animate-pulse py-2 text-center text-xs text-muted-foreground">
            loading…
          </div>
        )}
      </div>
    </div>
  );
}

function formatVal(v: unknown): string {
  if (v instanceof Date) return v.toISOString();
  if (typeof v === 'bigint') return v.toString();
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : v.toPrecision(6);
  return String(v);
}
