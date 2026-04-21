import { useMemo, useState } from 'react';
import { Columns3, Eye, EyeOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { TypeIcon } from '@/components/shared/TypeIcon';
import { useDatasets } from '@/store/datasets';
import { useSelection } from '@/store/selection';

export function ColumnVisibility() {
  const { datasets } = useDatasets();
  const {
    activeDataset,
    hiddenColumns,
    toggleColumnVisibility,
    showAllColumns,
    showOnlyColumns,
  } = useSelection();
  const [q, setQ] = useState('');
  const ds = datasets.find((d) => d.id === activeDataset);
  const schema = ds?.currentSchema ?? [];
  const hidden = new Set(activeDataset ? hiddenColumns[activeDataset] ?? [] : []);
  const shownCount = schema.length - hidden.size;

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return schema;
    return schema.filter((c) => c.name.toLowerCase().includes(needle));
  }, [schema, q]);

  if (!activeDataset || schema.length === 0) return null;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button size="sm" variant="outline" className="h-7 px-2 text-xs">
          <Columns3 className="h-3 w-3" />
          Columns <span className="font-mono opacity-60">{shownCount}/{schema.length}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-72" align="end">
        <div className="flex flex-col gap-2">
          <div className="flex gap-1">
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Filter columns…"
              className="h-7 flex-1 text-xs"
            />
          </div>
          <div className="flex items-center justify-between text-xs">
            <div className="flex gap-1">
              <button
                className="rounded px-2 py-0.5 hover:bg-accent"
                onClick={() => showAllColumns(activeDataset)}
              >
                Show all
              </button>
              <button
                className="rounded px-2 py-0.5 hover:bg-accent"
                onClick={() => showOnlyColumns(activeDataset, schema.map((c) => c.name), [])}
              >
                Hide all
              </button>
              {q && (
                <button
                  className="rounded px-2 py-0.5 hover:bg-accent"
                  onClick={() =>
                    showOnlyColumns(
                      activeDataset,
                      schema.map((c) => c.name),
                      filtered.map((c) => c.name),
                    )
                  }
                  title="Show only columns matching the search"
                >
                  Only matching
                </button>
              )}
            </div>
          </div>
          <div className="max-h-64 overflow-auto rounded-md border scrollbar-thin">
            {filtered.map((c) => {
              const isHidden = hidden.has(c.name);
              return (
                <button
                  key={c.name}
                  onClick={() => toggleColumnVisibility(activeDataset, c.name)}
                  className="flex w-full items-center gap-1.5 border-b px-2 py-1 text-left text-xs last:border-b-0 hover:bg-accent"
                >
                  {isHidden ? (
                    <EyeOff className="h-3 w-3 text-muted-foreground" />
                  ) : (
                    <Eye className="h-3 w-3 text-primary" />
                  )}
                  <TypeIcon type={c.type} />
                  <span className={`truncate ${isHidden ? 'text-muted-foreground line-through' : ''}`}>{c.name}</span>
                  <span className="ml-auto text-[0.6rem] uppercase opacity-50">{c.type}</span>
                </button>
              );
            })}
            {filtered.length === 0 && (
              <div className="px-2 py-1 text-xs text-muted-foreground">No matches</div>
            )}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
