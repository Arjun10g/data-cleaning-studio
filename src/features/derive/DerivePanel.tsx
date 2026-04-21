import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useDatasets } from '@/store/datasets';
import { useSelection } from '@/store/selection';

export function DerivePanel() {
  const { datasets, applyStep } = useDatasets();
  const { activeDataset } = useSelection();
  const ds = datasets.find((d) => d.id === activeDataset);
  if (!ds) return <p className="text-xs text-muted-foreground">No active dataset.</p>;

  return (
    <Tabs defaultValue="expr" className="flex flex-col gap-3">
      <TabsList>
        <TabsTrigger value="expr">Expression</TabsTrigger>
        <TabsTrigger value="ifelse">If/Else</TabsTrigger>
        <TabsTrigger value="bin">Bin</TabsTrigger>
        <TabsTrigger value="date">Date part</TabsTrigger>
      </TabsList>
      <TabsContent value="expr">
        <ExpressionForm dsId={ds.id} />
      </TabsContent>
      <TabsContent value="ifelse">
        <IfElseForm dsId={ds.id} columns={ds.currentSchema.map((c) => c.name)} />
      </TabsContent>
      <TabsContent value="bin">
        <BinForm dsId={ds.id} columns={ds.currentSchema.map((c) => c.name)} />
      </TabsContent>
      <TabsContent value="date">
        <DatePartForm dsId={ds.id} columns={ds.currentSchema.map((c) => c.name)} />
      </TabsContent>
    </Tabs>
  );
}

function ExpressionForm({ dsId }: { dsId: string }) {
  const { applyStep } = useDatasets();
  const [name, setName] = useState('new_column');
  const [expr, setExpr] = useState('');
  return (
    <div className="space-y-2">
      <Label>Name</Label>
      <Input value={name} onChange={(e) => setName(e.target.value)} />
      <Label>SQL expression</Label>
      <Textarea rows={4} value={expr} onChange={(e) => setExpr(e.target.value)} placeholder='"price" * 1.07' />
      <Button
        size="sm"
        className="w-full"
        disabled={!name || !expr}
        onClick={() => applyStep({ kind: 'derive', datasetId: dsId, newColumn: name, expr })}
      >
        Derive
      </Button>
    </div>
  );
}

function IfElseForm({ dsId, columns }: { dsId: string; columns: string[] }) {
  const { applyStep } = useDatasets();
  const [name, setName] = useState('flag');
  const [col, setCol] = useState(columns[0] ?? '');
  const [op, setOp] = useState('=');
  const [val, setVal] = useState('0');
  const [thenV, setThenV] = useState('1');
  const [elseV, setElseV] = useState('0');
  const expr = `CASE WHEN "${col}" ${op} ${val} THEN ${thenV} ELSE ${elseV} END`;
  return (
    <div className="space-y-2">
      <Label>New column</Label>
      <Input value={name} onChange={(e) => setName(e.target.value)} />
      <div className="grid grid-cols-3 gap-1">
        <Select value={col} onValueChange={setCol}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            {columns.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={op} onValueChange={setOp}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            {['=', '!=', '<', '<=', '>', '>='].map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}
          </SelectContent>
        </Select>
        <Input value={val} onChange={(e) => setVal(e.target.value)} />
      </div>
      <div className="grid grid-cols-2 gap-1">
        <div>
          <Label>Then</Label>
          <Input value={thenV} onChange={(e) => setThenV(e.target.value)} />
        </div>
        <div>
          <Label>Else</Label>
          <Input value={elseV} onChange={(e) => setElseV(e.target.value)} />
        </div>
      </div>
      <Button size="sm" className="w-full" onClick={() => applyStep({ kind: 'derive', datasetId: dsId, newColumn: name, expr })}>Derive</Button>
    </div>
  );
}

function BinForm({ dsId, columns }: { dsId: string; columns: string[] }) {
  const { applyStep } = useDatasets();
  const [col, setCol] = useState(columns[0] ?? '');
  const [name, setName] = useState(col ? `${col}_bin` : 'bin');
  const [method, setMethod] = useState<'quantile' | 'equalwidth' | 'custom'>('quantile');
  const [k, setK] = useState(4);
  const [breaks, setBreaks] = useState('0, 10, 20, 50, 100');
  return (
    <div className="space-y-2">
      <Label>Column</Label>
      <Select value={col} onValueChange={(v) => { setCol(v); setName(`${v}_bin`); }}>
        <SelectTrigger><SelectValue /></SelectTrigger>
        <SelectContent>
          {columns.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
        </SelectContent>
      </Select>
      <Label>New column</Label>
      <Input value={name} onChange={(e) => setName(e.target.value)} />
      <Label>Method</Label>
      <Select value={method} onValueChange={(v) => setMethod(v as typeof method)}>
        <SelectTrigger><SelectValue /></SelectTrigger>
        <SelectContent>
          {(['quantile', 'equalwidth', 'custom'] as const).map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}
        </SelectContent>
      </Select>
      {method === 'custom' ? (
        <>
          <Label>Breaks (comma separated)</Label>
          <Input value={breaks} onChange={(e) => setBreaks(e.target.value)} />
        </>
      ) : (
        <>
          <Label>k</Label>
          <Input type="number" value={k} onChange={(e) => setK(parseInt(e.target.value) || 2)} />
        </>
      )}
      <Button
        size="sm"
        className="w-full"
        disabled={!col || !name}
        onClick={() =>
          applyStep({
            kind: 'bin',
            datasetId: dsId,
            column: col,
            method,
            k: method !== 'custom' ? k : undefined,
            breaks: method === 'custom' ? breaks.split(',').map((s) => parseFloat(s.trim())).filter((n) => Number.isFinite(n)) : undefined,
            newColumn: name,
          })
        }
      >
        Bin
      </Button>
    </div>
  );
}

function DatePartForm({ dsId, columns }: { dsId: string; columns: string[] }) {
  const { applyStep } = useDatasets();
  const [col, setCol] = useState(columns[0] ?? '');
  const parts = ['year', 'month', 'day', 'dow', 'week', 'quarter', 'hour'];
  const [part, setPart] = useState('year');
  const name = `${col}_${part}`;
  return (
    <div className="space-y-2">
      <Label>Column</Label>
      <Select value={col} onValueChange={setCol}>
        <SelectTrigger><SelectValue /></SelectTrigger>
        <SelectContent>
          {columns.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
        </SelectContent>
      </Select>
      <Label>Part</Label>
      <Select value={part} onValueChange={setPart}>
        <SelectTrigger><SelectValue /></SelectTrigger>
        <SelectContent>
          {parts.map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}
        </SelectContent>
      </Select>
      <Button
        size="sm"
        className="w-full"
        onClick={() =>
          applyStep({
            kind: 'derive',
            datasetId: dsId,
            newColumn: name,
            expr: `extract('${part === 'dow' ? 'dow' : part}' FROM "${col}")`,
            type: 'integer',
          })
        }
      >
        Extract
      </Button>
    </div>
  );
}
