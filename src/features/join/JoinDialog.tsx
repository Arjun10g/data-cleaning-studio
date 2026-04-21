import { useMemo, useState, type ReactNode } from 'react';
import { safeId as nanoid } from '@/lib/utils/ids';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useDatasets } from '@/store/datasets';
import type { JoinType } from '@/engine/recipe/types';

const JOINS: JoinType[] = ['inner', 'left', 'right', 'full', 'semi', 'anti', 'cross'];

export function JoinDialog({ children }: { children: ReactNode }) {
  const { datasets, applyStep } = useDatasets();
  const [open, setOpen] = useState(false);
  const [left, setLeft] = useState(datasets[0]?.id ?? '');
  const [right, setRight] = useState(datasets[1]?.id ?? datasets[0]?.id ?? '');
  const [how, setHow] = useState<JoinType>('inner');
  const [pairs, setPairs] = useState<{ left: string; right: string }[]>([{ left: '', right: '' }]);
  const [sl, setSl] = useState('_x');
  const [sr, setSr] = useState('_y');

  const leftCols = useMemo(() => datasets.find((d) => d.id === left)?.currentSchema.map((c) => c.name) ?? [], [datasets, left]);
  const rightCols = useMemo(() => datasets.find((d) => d.id === right)?.currentSchema.map((c) => c.name) ?? [], [datasets, right]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New dataset from join</DialogTitle>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <Label>Left</Label>
            <Select value={left} onValueChange={setLeft}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {datasets.map((d) => (
                  <SelectItem key={d.id} value={d.id}>
                    {d.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Right</Label>
            <Select value={right} onValueChange={setRight}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {datasets.map((d) => (
                  <SelectItem key={d.id} value={d.id}>
                    {d.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="col-span-2">
            <Label>How</Label>
            <Select value={how} onValueChange={(v) => setHow(v as JoinType)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {JOINS.map((j) => (
                  <SelectItem key={j} value={j}>
                    {j}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {how !== 'cross' && (
            <div className="col-span-2 space-y-1">
              <Label>Key pairs</Label>
              {pairs.map((p, i) => (
                <div key={i} className="grid grid-cols-[1fr_auto_1fr_auto] items-center gap-1">
                  <Select
                    value={p.left}
                    onValueChange={(v) =>
                      setPairs((ps) => ps.map((pp, j) => (j === i ? { ...pp, left: v } : pp)))
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="left col" />
                    </SelectTrigger>
                    <SelectContent>
                      {leftCols.map((c) => (
                        <SelectItem key={c} value={c}>
                          {c}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <span>=</span>
                  <Select
                    value={p.right}
                    onValueChange={(v) =>
                      setPairs((ps) => ps.map((pp, j) => (j === i ? { ...pp, right: v } : pp)))
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="right col" />
                    </SelectTrigger>
                    <SelectContent>
                      {rightCols.map((c) => (
                        <SelectItem key={c} value={c}>
                          {c}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button variant="ghost" size="sm" onClick={() => setPairs((ps) => ps.filter((_, j) => j !== i))}>
                    ×
                  </Button>
                </div>
              ))}
              <Button variant="outline" size="sm" onClick={() => setPairs((ps) => [...ps, { left: '', right: '' }])}>
                + Add pair
              </Button>
            </div>
          )}
          <div>
            <Label>Left suffix</Label>
            <Input value={sl} onChange={(e) => setSl(e.target.value)} />
          </div>
          <div>
            <Label>Right suffix</Label>
            <Input value={sr} onChange={(e) => setSr(e.target.value)} />
          </div>
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button
            size="sm"
            disabled={!left || !right || (how !== 'cross' && pairs.some((p) => !p.left || !p.right))}
            onClick={async () => {
              await applyStep({
                kind: 'join',
                outputId: nanoid(10),
                left,
                right,
                how,
                on: pairs.filter((p) => p.left && p.right),
                suffix: [sl, sr],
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
