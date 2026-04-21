import * as Dropdown from '@radix-ui/react-dropdown-menu';
import { MoreHorizontal } from 'lucide-react';
import { useDatasets } from '@/store/datasets';
import { useSelection } from '@/store/selection';

export function RowContextMenu({
  globalIndex,
  onDelete,
}: {
  globalIndex: number;
  onDelete: () => Promise<void> | void;
}) {
  const { promoteHeader } = useDatasets();
  const { activeDataset } = useSelection();

  const item = 'block w-full cursor-pointer px-2 py-1 text-left text-xs hover:bg-accent';

  return (
    <Dropdown.Root>
      <Dropdown.Trigger asChild>
        <button
          className="opacity-0 transition-opacity group-hover/row:opacity-60 hover:opacity-100"
          onClick={(e) => e.stopPropagation()}
          aria-label="Row actions"
        >
          <MoreHorizontal className="h-3 w-3" />
        </button>
      </Dropdown.Trigger>
      <Dropdown.Content
        align="start"
        className="z-50 min-w-[10rem] rounded-md border bg-popover p-1 shadow-md"
      >
        <Dropdown.Item className={item} onSelect={() => void onDelete()}>
          Delete this row
        </Dropdown.Item>
        <Dropdown.Item
          className={item}
          onSelect={() => activeDataset && void promoteHeader(activeDataset, globalIndex)}
        >
          Promote to headers
        </Dropdown.Item>
      </Dropdown.Content>
    </Dropdown.Root>
  );
}
