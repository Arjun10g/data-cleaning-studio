import { useState, type ReactNode } from 'react';
import { safeId as nanoid } from '@/lib/utils/ids';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { useDatasets } from '@/store/datasets';

export function UnionDialog({ children }: { children: ReactNode }) {
  const { datasets, applyStep } = useDatasets();
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [strict, setStrict] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New dataset from union</DialogTitle>
        </DialogHeader>
        <div className="space-y-2">
          <Label>Select datasets (2+)</Label>
          <div className="flex flex-col gap-1">
            {datasets.map((d) => (
              <label key={d.id} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={selected.includes(d.id)}
                  onChange={(e) =>
                    setSelected((s) => (e.target.checked ? [...s, d.id] : s.filter((x) => x !== d.id)))
                  }
                />
                {d.name}
                <span className="text-xs text-muted-foreground">({d.rowCount.toLocaleString()} rows)</span>
              </label>
            ))}
          </div>
          <div className="flex items-center justify-between rounded-md border px-2 py-1">
            <span className="text-xs">Strict (require same schema)</span>
            <Switch checked={strict} onCheckedChange={setStrict} />
          </div>
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button
            size="sm"
            disabled={selected.length < 2}
            onClick={async () => {
              await applyStep({
                kind: 'union',
                outputId: nanoid(10),
                inputs: selected,
                strict,
              });
              setOpen(false);
            }}
          >
            Create
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
