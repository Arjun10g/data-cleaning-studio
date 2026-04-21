import { useMemo, useState } from 'react';
import { ChevronDown, Check, X } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { TypeIcon } from '@/components/shared/TypeIcon';
import { useDatasets } from '@/store/datasets';
import { useSelection } from '@/store/selection';

type CaseMode = 'none' | 'snake' | 'camel' | 'kebab' | 'title' | 'upper' | 'lower';

export function BulkRenameDialog() {
  const { datasets, applyStep } = useDatasets();
  const { activeDataset } = useSelection();
  const ds = datasets.find((d) => d.id === activeDataset);
  const [pattern, setPattern] = useState('');
  const [replacement, setReplacement] = useState('');
  const [regex, setRegex] = useState(false);
  const [caseMode, setCaseMode] = useState<CaseMode>('none');
  const [trim, setTrim] = useState(true);
  const [prefixStrip, setPrefixStrip] = useState('');
  const [suffixStrip, setSuffixStrip] = useState('');
  const [prefixAdd, setPrefixAdd] = useState('');
  const [suffixAdd, setSuffixAdd] = useState('');
  const [open, setOpen] = useState(false);
  const [scope, setScope] = useState<'all' | 'selected'>('all');
  const [selectedCols, setSelectedCols] = useState<string[]>([]);

  const schema = ds?.currentSchema ?? [];
  const scopeNames = scope === 'selected' ? new Set(selectedCols) : new Set(schema.map((c) => c.name));

  const preview = useMemo(() => {
    if (!ds) return [] as { from: string; to: string; inScope: boolean }[];
    const re = regex && pattern ? new RegExp(pattern, 'g') : null;
    return ds.currentSchema.map((c) => {
      const inScope = scopeNames.has(c.name);
      let v = c.name;
      if (!inScope) return { from: c.name, to: v, inScope };
      if (pattern) v = re ? v.replace(re, replacement) : v.split(pattern).join(replacement);
      if (trim) v = v.trim();
      if (prefixStrip && v.startsWith(prefixStrip)) v = v.slice(prefixStrip.length);
      if (suffixStrip && v.endsWith(suffixStrip)) v = v.slice(0, v.length - suffixStrip.length);
      if (prefixAdd) v = prefixAdd + v;
      if (suffixAdd) v = v + suffixAdd;
      if (caseMode === 'upper') v = v.toUpperCase();
      else if (caseMode === 'lower') v = v.toLowerCase();
      return { from: c.name, to: v, inScope };
    });
  }, [ds, pattern, replacement, regex, trim, prefixStrip, suffixStrip, prefixAdd, suffixAdd, caseMode, scopeNames]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          Bulk rename
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Bulk rename columns</DialogTitle>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-2">
          <div className="col-span-2">
            <Label>Scope</Label>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-md border bg-background p-0.5 text-xs">
                <button
                  onClick={() => setScope('all')}
                  className={`rounded px-2 py-0.5 ${scope === 'all' ? 'bg-accent' : 'hover:bg-accent/50'}`}
                >
                  All columns ({schema.length})
                </button>
                <button
                  onClick={() => setScope('selected')}
                  className={`rounded px-2 py-0.5 ${scope === 'selected' ? 'bg-accent' : 'hover:bg-accent/50'}`}
                >
                  Selected
                </button>
              </div>
              {scope === 'selected' && (
                <ColumnMultiSelect
                  schema={schema}
                  selected={selectedCols}
                  onChange={setSelectedCols}
                />
              )}
            </div>
          </div>

          <div>
            <Label>Find</Label>
            <Input value={pattern} onChange={(e) => setPattern(e.target.value)} />
          </div>
          <div>
            <Label>Replace</Label>
            <Input value={replacement} onChange={(e) => setReplacement(e.target.value)} />
          </div>
          <div className="col-span-2 flex items-center justify-between rounded-md border px-2 py-1">
            <span className="text-xs">Regex</span>
            <Switch checked={regex} onCheckedChange={setRegex} />
          </div>
          <div className="col-span-2 flex items-center justify-between rounded-md border px-2 py-1">
            <span className="text-xs">Trim whitespace</span>
            <Switch checked={trim} onCheckedChange={setTrim} />
          </div>
          <div className="col-span-2">
            <Label>Case</Label>
            <Select value={caseMode} onValueChange={(v) => setCaseMode(v as CaseMode)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {['none', 'snake', 'camel', 'kebab', 'title', 'upper', 'lower'].map((t) => (
                  <SelectItem key={t} value={t}>
                    {t}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Strip prefix</Label>
            <Input value={prefixStrip} onChange={(e) => setPrefixStrip(e.target.value)} />
          </div>
          <div>
            <Label>Strip suffix</Label>
            <Input value={suffixStrip} onChange={(e) => setSuffixStrip(e.target.value)} />
          </div>
          <div>
            <Label>Add prefix</Label>
            <Input value={prefixAdd} onChange={(e) => setPrefixAdd(e.target.value)} />
          </div>
          <div>
            <Label>Add suffix</Label>
            <Input value={suffixAdd} onChange={(e) => setSuffixAdd(e.target.value)} />
          </div>
        </div>
        <div className="max-h-40 overflow-auto rounded-md border p-2 text-xs scrollbar-thin">
          {preview.filter((p) => p.from !== p.to).length === 0 ? (
            <p className="text-muted-foreground">No changes.</p>
          ) : (
            <ul>
              {preview
                .filter((p) => p.from !== p.to)
                .map((p) => (
                  <li key={p.from} className="flex justify-between gap-2 font-mono">
                    <span className="truncate opacity-60">{p.from}</span>
                    <span>→</span>
                    <span className="truncate">{p.to}</span>
                  </li>
                ))}
            </ul>
          )}
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button
            size="sm"
            disabled={!ds || (scope === 'selected' && selectedCols.length === 0)}
            onClick={async () => {
              if (!ds) return;
              await applyStep({
                kind: 'bulkRename',
                datasetId: ds.id,
                pattern,
                replacement,
                regex,
                scope,
                columns: scope === 'selected' ? selectedCols : undefined,
                caseMode,
                trim,
                prefixStrip,
                suffixStrip,
                prefixAdd,
                suffixAdd,
              });
              setOpen(false);
            }}
          >
            Apply
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ColumnMultiSelect({
  schema,
  selected,
  onChange,
}: {
  schema: { name: string; type: import('@/engine/types').ColumnType }[];
  selected: string[];
  onChange: (next: string[]) => void;
}) {
  const [q, setQ] = useState('');
  const selectedSet = new Set(selected);
  const filtered = q
    ? schema.filter((c) => c.name.toLowerCase().includes(q.toLowerCase()))
    : schema;
  const summary = selected.length
    ? selected.slice(0, 2).join(', ') + (selected.length > 2 ? `, +${selected.length - 2}` : '')
    : 'Pick columns…';
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button size="sm" variant="outline" className="h-8 justify-between px-2 text-xs">
          <span className="max-w-[16rem] truncate">{summary}</span>
          <ChevronDown className="h-3 w-3 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80" align="start">
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-1">
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search columns…"
              className="h-7 flex-1 text-xs"
            />
            {selected.length > 0 && (
              <Button
                size="sm"
                variant="ghost"
                className="h-7 px-2 text-xs"
                onClick={() => onChange([])}
              >
                <X className="h-3 w-3" />
                Clear
              </Button>
            )}
          </div>
          {selected.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {selected.map((n) => (
                <span
                  key={n}
                  className="group flex items-center gap-1 rounded-md border bg-muted px-1.5 py-0.5 font-mono text-[0.65rem]"
                >
                  {n}
                  <button
                    onClick={() => onChange(selected.filter((x) => x !== n))}
                    className="opacity-60 hover:opacity-100"
                    aria-label={`Remove ${n}`}
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                </span>
              ))}
            </div>
          )}
          <div className="flex items-center justify-between text-[0.65rem]">
            <button
              className="rounded px-2 py-0.5 hover:bg-accent"
              onClick={() => onChange(Array.from(new Set([...selected, ...filtered.map((c) => c.name)])))}
            >
              Select {filtered.length === schema.length ? 'all' : `matching (${filtered.length})`}
            </button>
            <span className="text-muted-foreground">
              {selected.length}/{schema.length} selected
            </span>
          </div>
          <div className="max-h-60 overflow-auto rounded-md border scrollbar-thin">
            {filtered.map((c) => {
              const on = selectedSet.has(c.name);
              return (
                <button
                  key={c.name}
                  onClick={() =>
                    onChange(on ? selected.filter((x) => x !== c.name) : [...selected, c.name])
                  }
                  className="flex w-full items-center gap-1.5 border-b px-2 py-1 text-left text-xs last:border-b-0 hover:bg-accent"
                >
                  <span
                    className={`flex h-3 w-3 items-center justify-center rounded-sm border ${
                      on ? 'bg-primary text-primary-foreground' : ''
                    }`}
                  >
                    {on && <Check className="h-2.5 w-2.5" />}
                  </span>
                  <TypeIcon type={c.type} />
                  <span className="truncate">{c.name}</span>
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
