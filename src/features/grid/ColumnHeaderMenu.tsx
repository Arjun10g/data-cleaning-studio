import { MoreHorizontal } from 'lucide-react';
import * as Dropdown from '@radix-ui/react-dropdown-menu';
import { useDatasets } from '@/store/datasets';
import { useSelection } from '@/store/selection';
import { cn } from '@/lib/utils/cn';

export function ColumnHeaderMenu({ column }: { column: string }) {
  const { applyStep } = useDatasets();
  const { activeDataset, setPanel, setActiveColumn } = useSelection();

  const item = 'block w-full cursor-pointer px-2 py-1 text-left text-xs hover:bg-accent';

  return (
    <Dropdown.Root>
      <Dropdown.Trigger asChild>
        <button className="ml-auto p-0.5 opacity-0 group-hover:opacity-60 hover:opacity-100" onClick={(e) => e.stopPropagation()}>
          <MoreHorizontal className="h-3 w-3" />
        </button>
      </Dropdown.Trigger>
      <Dropdown.Content
        className="z-50 min-w-[9rem] rounded-md border bg-popover p-1 shadow-md"
        align="start"
      >
        <Dropdown.Item
          className={cn(item)}
          onSelect={() => {
            setActiveColumn(column);
            setPanel('transform');
          }}
        >
          Transform…
        </Dropdown.Item>
        <Dropdown.Item
          className={cn(item)}
          onSelect={() => {
            setActiveColumn(column);
            setPanel('distributions');
          }}
        >
          Distribution
        </Dropdown.Item>
        <Dropdown.Item
          className={cn(item)}
          onSelect={() => {
            setActiveColumn(column);
            setPanel('outliers');
          }}
        >
          Flag outliers…
        </Dropdown.Item>
        <Dropdown.Item
          className={cn(item)}
          onSelect={async () => {
            if (!activeDataset) return;
            await applyStep({ kind: 'drop', datasetId: activeDataset, columns: [column] });
          }}
        >
          Drop column
        </Dropdown.Item>
        <Dropdown.Item
          className={cn(item)}
          onSelect={async () => {
            if (!activeDataset) return;
            await applyStep({
              kind: 'sort',
              datasetId: activeDataset,
              by: [{ column, desc: false }],
            });
          }}
        >
          Sort ascending
        </Dropdown.Item>
        <Dropdown.Item
          className={cn(item)}
          onSelect={async () => {
            if (!activeDataset) return;
            await applyStep({
              kind: 'sort',
              datasetId: activeDataset,
              by: [{ column, desc: true }],
            });
          }}
        >
          Sort descending
        </Dropdown.Item>
      </Dropdown.Content>
    </Dropdown.Root>
  );
}
