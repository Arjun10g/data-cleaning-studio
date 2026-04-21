import { useState } from 'react';
import { X, Plus, Pencil } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useDatasets } from '@/store/datasets';
import { useSelection } from '@/store/selection';
import { FilterBuilder } from './FilterBuilder';
import { ColumnVisibility } from '@/features/grid/ColumnVisibility';

export function FilterBar() {
  const { recipe, datasets, applyStep, removeStep, replaceStep } = useDatasets();
  const { activeDataset } = useSelection();
  const [addOpen, setAddOpen] = useState(false);
  const [editIndex, setEditIndex] = useState<number | null>(null);

  if (!activeDataset) return null;
  const ds = datasets.find((d) => d.id === activeDataset);
  const schema = ds?.currentSchema ?? [];

  const filters = recipe.steps
    .map((s, i) => ({ s, i }))
    .filter(({ s, i }) => s.kind === 'filter' && s.datasetId === activeDataset && recipe.enabled[i]);

  const editingStep = editIndex !== null ? recipe.steps[editIndex] : null;
  const editingFilter = editingStep && editingStep.kind === 'filter' ? editingStep : null;

  return (
    <div className="flex flex-wrap items-center gap-1 border-b bg-card/50 px-3 py-1">
      <span className="text-xs font-medium text-muted-foreground">Filters:</span>
      {filters.map(({ s, i }) =>
        s.kind === 'filter' ? (
          <span
            key={i}
            className="group flex items-center gap-1 rounded-md border bg-background px-2 py-0.5 font-mono text-xs"
            title={s.expr}
          >
            {s.label ?? s.expr}
            <button
              className="opacity-40 group-hover:opacity-100"
              onClick={() => setEditIndex(i)}
              aria-label="Edit filter"
              title="Edit"
            >
              <Pencil className="h-3 w-3" />
            </button>
            <button
              className="opacity-40 group-hover:opacity-100"
              onClick={() => removeStep(i)}
              aria-label="Remove filter"
              title="Remove"
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        ) : null,
      )}

      <Popover open={addOpen} onOpenChange={setAddOpen}>
        <PopoverTrigger asChild>
          <Button size="sm" variant="outline" className="h-7 px-2 text-xs">
            <Plus className="h-3 w-3" />
            Add filter
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-96" align="start">
          <FilterBuilder
            schema={schema}
            onCancel={() => setAddOpen(false)}
            onApply={async (v) => {
              await applyStep({
                kind: 'filter',
                datasetId: activeDataset,
                expr: v.expr,
                label: v.label,
                condition: v.condition,
              });
              setAddOpen(false);
            }}
          />
        </PopoverContent>
      </Popover>

      {editingFilter && (
        <Popover open={editIndex !== null} onOpenChange={(v) => !v && setEditIndex(null)}>
          <PopoverTrigger asChild>
            <span className="sr-only">edit</span>
          </PopoverTrigger>
          <PopoverContent className="w-96" align="start">
            <FilterBuilder
              schema={schema}
              initial={{
                expr: editingFilter.expr,
                label: editingFilter.label,
                condition: editingFilter.condition,
              }}
              onCancel={() => setEditIndex(null)}
              onApply={async (v) => {
                if (editIndex === null) return;
                await replaceStep(editIndex, {
                  kind: 'filter',
                  datasetId: activeDataset,
                  expr: v.expr,
                  label: v.label,
                  condition: v.condition,
                });
                setEditIndex(null);
              }}
            />
          </PopoverContent>
        </Popover>
      )}

      <div className="ml-auto flex items-center gap-1">
        <ColumnVisibility />
      </div>
    </div>
  );
}
