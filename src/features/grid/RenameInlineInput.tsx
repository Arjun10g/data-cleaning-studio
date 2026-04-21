import { useState } from 'react';
import { useDatasets } from '@/store/datasets';
import { useSelection } from '@/store/selection';

export function RenameInlineInput({ name }: { name: string }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(name);
  const { applyStep } = useDatasets();
  const { activeDataset } = useSelection();

  if (!editing) {
    return (
      <span
        className="cursor-text truncate"
        onDoubleClick={(e) => {
          e.stopPropagation();
          setValue(name);
          setEditing(true);
        }}
        title={name}
      >
        {name}
      </span>
    );
  }
  return (
    <input
      autoFocus
      className="h-5 w-28 rounded border bg-background px-1 text-xs"
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onBlur={() => setEditing(false)}
      onKeyDown={async (e) => {
        if (e.key === 'Escape') setEditing(false);
        if (e.key === 'Enter' && value && value !== name && activeDataset) {
          await applyStep({
            kind: 'rename',
            datasetId: activeDataset,
            map: { [name]: value },
          });
          setEditing(false);
        }
      }}
      onClick={(e) => e.stopPropagation()}
    />
  );
}
