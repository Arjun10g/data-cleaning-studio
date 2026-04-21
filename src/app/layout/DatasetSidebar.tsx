import { useDatasets } from '@/store/datasets';
import { useSelection } from '@/store/selection';
import { cn } from '@/lib/utils/cn';
import { Button } from '@/components/ui/button';
import { Plus, Table2, Trash2 } from 'lucide-react';
import { ImportButton } from '@/features/import/ImportButton';
import { JoinDialog } from '@/features/join/JoinDialog';
import { UnionDialog } from '@/features/join/UnionDialog';

export function DatasetSidebar() {
  const { datasets, deleteDataset } = useDatasets();
  const { activeDataset, setActiveDataset } = useSelection();

  return (
    <aside className="flex w-56 flex-col border-r bg-card">
      <div className="flex items-center justify-between border-b px-3 py-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Datasets
        </span>
        <ImportButton compact />
      </div>
      <nav className="flex-1 overflow-auto scrollbar-thin">
        {datasets.map((d) => (
          <div
            key={d.id}
            className={cn(
              'group relative flex w-full items-center gap-2 border-b border-border/40 px-3 py-2 text-left text-sm hover:bg-accent/50',
              activeDataset === d.id && 'bg-accent',
            )}
          >
            <button
              onClick={() => setActiveDataset(d.id)}
              className="flex min-w-0 flex-1 items-center gap-2 text-left"
            >
              <Table2 className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              <div className="flex min-w-0 flex-col">
                <span className="truncate font-medium">{d.name}</span>
                <span className="text-[0.675rem] text-muted-foreground">
                  {d.rowCount.toLocaleString()} rows × {d.currentSchema.length} cols
                </span>
              </div>
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                if (confirm(`Delete "${d.name}" and all its downstream steps?`)) {
                  void deleteDataset(d.id);
                }
              }}
              className="opacity-0 group-hover:opacity-60 hover:opacity-100 transition-opacity"
              aria-label={`Delete ${d.name}`}
              title="Delete dataset"
            >
              <Trash2 className="h-3.5 w-3.5 text-destructive" />
            </button>
          </div>
        ))}
      </nav>
      <div className="flex gap-1 border-t p-2">
        <JoinDialog>
          <Button variant="outline" size="sm" className="flex-1 text-xs">
            <Plus className="h-3 w-3" /> Join
          </Button>
        </JoinDialog>
        <UnionDialog>
          <Button variant="outline" size="sm" className="flex-1 text-xs">
            <Plus className="h-3 w-3" /> Union
          </Button>
        </UnionDialog>
      </div>
    </aside>
  );
}
